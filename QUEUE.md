> **The queue of record moved on 7 December 2026.** Open work for Connect, Public and SPILL now lives on the board in ~/workspace/queue/ (board.json; human view board.html). This file is history — do not add new items here; new work enters the board at Triage.

# QUEUE — full items
**Badger Supports Connect · home.badgersupports.org**
**Rebuilt 11 August 2026 from fourteen planning documents, the repo and the git history.**
Replaces the QUEUE.md cut 2 August 2026.

**Queue reduction, 11 November 2026.** This file was cut from 19,582 lines by evidence-based archival: every entry verifiably complete, superseded or closed by Nicholas's recorded rulings moved to the Retired section at the end of this file as a one-line row with its evidence (commit, batch or ruling). The full text of everything removed is preserved in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md` (taken before the first cut) and in git at `48bcc07`. What remains is open work, work built locally and awaiting publish, still-binding rulings and records, and the Retired index itself. `tools/queue_integrity.py --strict` passes. Retired baseline items' criteria stood verbatim in the Retired section until his pointer-only ruling of 11 November 2026; they are pointers now, the full text in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md` and in git at `48bcc07`, and the guard's baseline was re-struck in the same commit that converted them (Session 13). A records cleanup on 13 November 2026 moved thirteen more closed items (WM-1, GOAL-GRACE, PSG-1–PSG-5, WIZ-3, WIZ-4, DEF-2, DEF-6, DEF-9, DEF-13) to a *Completed and archived 13 November 2026* table in the Retired section, on the same evidence standard; their full text is in `Admin/_archive/QUEUE-before-cleanup-2026-11-13.md` and in git at `00b4699`. **His ruling of 11 November 2026, recorded at the merge pass: this file is accepted at its present size (4,387 lines after Session 13's conversion). The ~1,000-line target is withdrawn. Do not convert the open queue or the dated ruling records to pointers; no future session re-attempts the reduction.**

**Migration numbers — the standing record.** The highest migration number on `main` is **085** (`085_centre_instruction_refusals`). The next migration merged to `main` takes **086**, and the commit that merges it updates this line in the same change. A branch takes its number from this line, never from its own tree alone: on 13 November 2026 two branches each took 051, and the deploy failed at Netlify's migration stage with nothing applied. `ops/p27_migrationnumbers.mjs` fails tier 1 on a shared number; this record is what stops two branches choosing the same one.

---

## How to read this file

Use this file’s headings to find the exact selected ID or title; return matching heading lines,
then read its complete item, including nested sections, acceptance, dependencies, current status
and cited amendments. Stop at the next heading of the same or higher level; a deeper heading
does not end the item. Expand relevant context when needed. **Never read this file whole.**
Before writing, resolve current authorization, the owning handoff, actual source/base and
protected paths. `RUN.md` was retired in August 2026; no second queue or index is needed.

Every item has the same five parts:

| Part | What it is |
|---|---|
| **Why** | What is wrong or missing now, in one or two sentences |
| **Build** | What to make. Numbered, so a brief can quote a number |
| **Accept** | How a session proves it. Each line is checkable by a command or by looking |
| **Files** | The literal `files:` list for the brief. An implementer that needs one not on the list stops |
| **Lane** | SMALL · CAREFUL · CONTENT · STANDARD — defined in the table directly below |


### The three lanes

**Recovered 7 September 2026 from `8.11 Build Session/OVERNIGHT.md` at commit `fb6be3e`, verbatim.**
That file is in no working tree — this table used to cite it as "`OVERNIGHT.md` §4" and the citation
had been dangling. The definitions live here now, where they are read.

| Lane | What it is | Ceremony |
|---|---|---|
| **SMALL** | A wrong result is visible the moment you look | Batch three to six into **one brief, one dispatch, one probe**. One line per item in the report. No calibration break for something that cannot regress in silence |
| **CAREFUL** | Touches a check, a guard, the editor's own chrome, the database, or authored text | Full loop, mutation-tested guard by guard, reviewer challenge, nothing optional |
| **CONTENT** | Someone else's words | Transcription fidelity. Mechanical extraction, never retyping. Declare every change you do make |
| **STANDARD** | Both halves, a behaviour change short of a check, a guard or a tier | Batch three to six into one brief, like SMALL (his ruling, 30 Oct 2026). The batch commits only when every item's Accept lines pass |

His correction, 9 August 2026: *"the small things should not be taking forever."* A one-line CSS fix
earned a brief, a probe and three calibration breaks once. Do not repeat it.

**Sizes are working hours in a container, not calendar time.** They assume one implementer with
the file set already open. A half-day is about four hours.

**Every item below carries `overnight: yes` unless it says otherwise.** `overnight: no` means it
needs a taste ruling, spends money, or reaches members, and it waits for Nicholas.

---

# PRIORITY 1 · CONFORMANCE — make the page match the prototype

**Superseded 6 Oct 2026 (AM13) — his words: "The events layout is fine, supercede and close other queued items."** The live Events layout stands, and
nothing here is built against the 11 August mock-up again. Every row keeps its history. Rows whose only remaining work was
matching the mock-up are closed; rows that also owe something else keep that part open, named on the row: CONF-1 and
CONF-21 (an event's Responsibilities are shown to members nowhere; Sign Up opens a new tab without telling a screen
reader), CONF-27 (type labels differ in case from view to view), and EV-10, EV-11, EV-13 and EV-14 (features of the 11
August decisions, not the mock-up's layout). Rows already Complete or Superseded on 5 Oct are unchanged.

**Thirty numbered items, twenty-nine of them buildable.** They are the measured difference between
the prototype he approved and what nine overnight items actually built. The measurements are in
`out/night/CONFORMANCE-V6.md`; **the numbering here is that file's numbering**, so one item can be
read in both files at once. **The order below is that file's §2 — visible impact, not item number.**

**The authority is `EVENTS-DECISIONS-V6-20260811.md`.** Where it is silent,
`EVENTS-DECISIONS-20260811.md` governs. Where that is silent, the prototype governs.

---

### What is already built, and what this list does to it

Nine events items landed overnight on 11 August and **nothing was pushed**: EV-0, EV-1, EV-2, EV-3,
EV-4, EV-5, EV-6, EV-8, EV-9. **EV-7, the photograph card, is built and blocked from `main`** by
DEF-6 and DEF-11. Five were never built — EV-10 … EV-14 — and they follow this list.

The nine were built from `EVENTS-DECISIONS-20260811.md` plus a written extraction of the prototype,
**never from the prototype itself**. That is why the page does not match, and it is not a defect in
any of the nine. Where an item below changes what one of them built it carries a **Supersedes**
line saying which and why. **Nothing that landed is being reverted.**

---

### Rulings that bind every item below — do not re-derive them at 3 a.m.

**1 · The prototype is the source of truth.** Build by rendering `out/night/v6-UPLOADED.html` and
measuring it — **not** by reading a summary of it, and that includes not reading
`out/night/MAP-PROTOTYPE.md` as a substitute.

**2 · FIVE places where the prototype does NOT win** (`EVENTS-DECISIONS-V6-20260811.md` §1, and
its Addendum C for `1e`):

| # | The prototype does | The site does instead | Where it bites |
|---|---|---|---|
| 1a | three touch targets under 44px | **44px minimum — grow the box, never the ink** | CONF-6 · CONF-8 · CONF-22 |
| 1b | `opacity:.88` on the date block, failing AA on three of seven colours | a route measuring **≥4.5:1 on all seven**, reported per colour | already true in the build — keep it |
| 1c | three explanatory sentences under controls | **no helper text** | CONF-19 · CONF-21 · CONF-23 |
| 1d | two identifiable real people as JPEGs | **nothing from the prototype's image set enters `repo/`** | every item |
| **1e** | **every highlight red, on all seven teams** | **the highlight's shape and weight come from the prototype; its colour follows the team** | CONF-4 |

**3 · The filter row is exactly four chips and no others** — `All Events`, `Sign-Ups Open`,
`Past Events` in the row; `Not Interested` pinned at the foot, separated. **Decision 8's
seven-filter list is superseded.** CONF-10 and CONF-11. The filtering *code* for the three removed
chips stays in place so any of them can come back in minutes; only the chips go.

**4 · Programs sees both Craft Nights and Workshops as theirs.** Colour still follows the **event
type** — orange for a Craft Night, blue for a Workshop — so nothing Programs owns falls through to
grey. The seven colours are unchanged.

**5 · The type floor is sitewide and has THREE tiers** (Addendum A — the single-floor version was
unbuildable and is withdrawn):

| Class | Floor |
|---|---|
| Body copy, labels, buttons — anything read as a sentence | **14px** |
| Dense grid furniture — month-grid blocks, count pills | **12.5px** |
| **The date block's weekday and month lines, and nothing else on the site** | **11px** |

The date block is a calendar glyph, not prose — a three-letter weekday over a 34px day number, the
way every calendar draws it. **Its compensating control is contrast, already measured at 4.75–6.60:1
across all seven colours.** So `CONFORMANCE-V6.md` §3.7 was right to close those lines, and no item
below touches them. Everything else on the events page that is under 14px and is not grid furniture
**is in scope for SITE-4**, not for this list.

**6 · The role pills that are not `Helpers Needed` get one `Roles needed` row inside the pop-up's
`Details` section** (Addendum B). Not a block of its own, not on the card. **This unblocks CONF-21.**

**7 · `CONF-23` and `EV-10` are one pop-up shell, built once** (Addendum E). See CONF-23's Watch.

---

### Three numbers in `CONFORMANCE-V6.md` that were wrong — all three now ruled

**Read this before quoting any figure out of that file. Do not re-derive it.**

**a · The hours. `33.5 h` is the planning figure, ruled.** `CONFORMANCE-V6.md` §2's lane table says
29 items / **38 h**; its own per-item hours and its own rank table both sum to **33.5 h**. Its lane
counts are wrong in the same table. **The ruled figures are: 30 items, 29 buildable, 33.5 h, lanes
CAREFUL 7 · SMALL 16 · CONTENT 6.** `EVENTS-DECISIONS-V6-20260811.md` §8's 38 h headline is
superseded by its own Addendum E.

**b · The type floor. Resolved by Addendum A** — three tiers, not one, set out in rider 5 above. The
date block's 11px weekday and 11.5px month are a **named exception with contrast as the compensating
control**, so `CONFORMANCE-V6.md` §4.10's "Not a change item" and §3.7's "matching and closed" both
stand. **No item in this list applies a type floor.** The rest of the sitewide sweep is **SITE-4**.

**c · The role pills. Resolved by Addendum B** — one **`Roles needed`** row inside the pop-up's
`Details` section. **CONF-21 is unblocked.** If it reads badly as one row it becomes a block later;
nothing is lost either way.

---

### The order — `CONFORMANCE-V6.md` §2, by visible impact

**A session that runs out of time should stop after rank 5** and will already look like the
prototype. Say where you stopped.

| Rank | Item(s) | Size | Lane | What it fixes |
|---|---|---|---|---|
| 1 | **CONF-1** | 3 h | CAREFUL | 524px card → 222px. Three cards above the fold instead of one. **This is the complaint** |
| 2 | **CONF-10** (+ CONF-28, a no-op) | 1.5 h | SMALL | Seven chips → three. Gives back 165px at 390 before the first event |
| 3 | **CONF-13** | 2.5 h | CAREFUL | Month drop-downs in the list — one of the three he named by hand |
| 4 | **CONF-12** | 1 h | SMALL | The red split button becomes a soft pill on a cream track |
| 5 | **CONF-17** | 1.5 h | CAREFUL | Hide the weekends — recovers 29% of the month's width |
| 6 | **CONF-21** | 4 h | CAREFUL | The Details pop-up. Where CONF-1's content has to land |
| 7 | **CONF-6 · 7 · 8 · 9** | 2.75 h | SMALL | The action row, as one pass |
| 8 | **CONF-16** | 1.5 h | CAREFUL | The month bar — today a month with no events cannot be reached |
| 9 | **CONF-23** | 6 h | CAREFUL | Editing becomes a pop-up. Largest item; only a director sees it |
| 10 | **CONF-11** | 1 h | CAREFUL | `Not Interested` pinned at the foot |
| 11 | **CONF-2 · 3 · 5** | 1 h | SMALL | Card density trim — 31px per card |
| 12 | **CONF-20** | 1 h | SMALL | Layer chips read as a legend, not as checkboxes |
| 13 | **CONF-4** | 1 h | SMALL | The highlight becomes a filled badge |
| 14 | **CONF-18** | 1 h | CONTENT | The month legend — seven colours currently explained by nothing |
| 15 | **CONF-15** | 0.75 h | SMALL | The Next Three rail |
| 16 | **CONF-22** | 1 h | SMALL | The day pop-out |
| 17 | **CONF-24 · 25 · 26 · 27** | 1.5 h | CONTENT | Copy. Read, not seen. Do them together |
| 18 | **CONF-14** | 0.5 h | SMALL | Past events as a drop-down — free after CONF-13 |
| 19 | **CONF-30** | 0.5 h | SMALL | The admin strip — a decision, not a build |
| 20 | **CONF-19 · 29** | 0.5 h | CONTENT | Ruled out, or near-invisible |

**Measured total: 33.5 h over 29 buildable items** — CAREFUL 7 / 19.5 h · SMALL 16 / 11.25 h ·
CONTENT 6 / 2.75 h. CONF-28 is a no-op carrying 0 h.

---

**All thirty items in this section are closed.** The mock-up-matching rows were superseded on 6 Oct 2026 (AM13); CONF-1, CONF-21 and CONF-27 were closed by his answers of 7 and 16 Oct 2026. All thirty were archived on 11 Nov 2026 — see RETIRED for each item's evidence and acceptance criteria. The rulings above still bind any future Events work.

---

# PRIORITY 1b · THE EVENTS ITEMS NEVER BUILT — FOUR OF THE FIVE STAY HERE

**All five events items are closed.** EV-10, EV-11, EV-13 and EV-14 were built in October 2026 (EV-13's last open line was closed by his ruling of 16 Oct 2026); EV-12 became WM-1. All were archived on 11 Nov 2026 — see RETIRED. **OWED-5a stays below: it is unowned and waits for his ruling.**

---

## JUMP-LISTS · The five "Jump to…" lists, restored

### Why
Nicholas removed the filter chips and jump lists site-wide on 15 November 2026
(`dd2e276`), then ruled on 16 November 2026, on the filter-removal loss audit
(`~/workspace/FILTER-REMOVAL-LOSS-AUDIT-2026-11-16.md`), that the five jump lists
come back: Help, Initiatives, the notice documents, Changelog, Design System.

### Build
Built on branch `jump-lists-restore-2026-11-16` (off main `1142bee`), in
`repo/assets/js/app.js` only, plus the regenerated MAP.md:

1. Each list recovered from `dd2e276`'s parent and restored in its original
   markup (`.jump-list` nav, `data-nostamp`, the original aria labels and
   fragment hrefs), with the SKEL_SHAPE `text:1` line each removal took out
   put back in the five shapes (changelog, initiatives, help, notice-doc,
   design-system).
2. Help: the list enumerates `d.sections` plus `d.admin` for directors, and
   the fold-opening click listener that went at the merge (`5b2fb96`) is
   restored with it — a chip opens its question's `<details>` and the
   site-wide bare-fragment handler scrolls to it.
3. Initiatives: the page is summary cards and separate articles now, so the
   list names the summary cards the index draws (each carries `id="init-<id>"`);
   the card's own foot link remains the way into its article.
4. Notice documents: the agreement now closes the page (his ruling,
   15 November 2026), so the list stands directly above the document card
   instead of under the agreement. Sections and terms, `#lg-<id>` anchors,
   unchanged.

### Accept
- Seeded-rig walk (demo director), 23/23: every list renders with the page's
  real entries (Help 18, Initiatives 6, AI Policy 6, SPILL AI Policy 6,
  Changelog 14, Design System 9); two entries per page clicked and landed
  (Help's folds open); zero page errors. Handoff:
  `~/workspace/JUMP-LISTS-RESTORE-HANDOFF-2026-11-16.md`.
- Bundle gate 196/0. Narrowed check (skeleton, editable, roundtrip, ux3,
  notice, legal, search, changelog words) — nothing failed in what ran:
  suite_notice 29/0, suite_legal_documents 60/0, suite_search 49/0,
  changelog source check 14/0.
- Skeleton gate: 7 findings, the identical set (severity, id, where) to a
  baseline run on pristine `1142bee` — all pre-existing. Editable gate: the
  same 6 findings as baseline.
- Not run: the full check (merge-time gate). gates/ux3.mjs and
  gates/roundtrip.mjs cannot sign in — both fill the password field directly
  and time out against the two-step door, identically on pristine main;
  pre-existing, recorded in the handoff, not this item's to fix.

### Files
files: repo/assets/js/app.js, MAP.md, QUEUE.md

### Lane
STANDARD

**Closed 22 November 2026:** branch merged at `39c7b14c`, shipped in Connect pass 5 (merge `c2eb1043` at main, pushed; pass 5 verified live 21 November 2026).

---
## QOL-POINTS-ACTIVITY · Recent activity under Points and Coins — BUILT 16 November 2026, awaiting the next pass

**Ruled BUILD by Nicholas, 16 November 2026** (three-site quality-of-life ruling round, Connect item 4;
audit: `~/workspace/QOL-AUDIT-2026-11-16-CONNECT.md` §4). Branch `connect-qol-points-activity-2026-11-16`
off main `1142bee`; not merged, not pushed. Handoff: `~/workspace/CONNECT-QOL-POINTS-ACTIVITY-HANDOFF-2026-11-16.md`.

### Why
My Account's Badges & Rewards card showed the Points and Coins totals and nothing underneath
them, though the per-person ledger exists on the server — a member whose balance changed had
no surface that said what happened.

### Build
1. A "Recent activity" list at the foot of the Badges & Rewards card: the member's five latest
   ledger rows in plain words — the row's reason, the signed points/coins amount, the date.
2. Read from the `history` the `myRewards` read already returns; no new server surface. The
   route reads the session's own username only, so no member can read another's rows.
3. An entry with no stored reason (a correction) reads by its source name; an entry recorded
   at nothing shows its reason and day with no amount. Empty ledger: "No rewards yet."

### Accept
- Bundle gate 196/0; suite_myaccount 24/0; suite_peoplequiz 474/0 (each suite on a fresh rig).
- Rig proof: a member with three entries sees all three with amounts and dates, and the totals
  reconcile (550 points, 20 coins); a member with none sees "No rewards yet."; `myRewards`
  answers the session's own rows even when the call names another member.
- Screenshots: `~/workspace/shots/connect-qol-points-activity-{entries,empty}-2026-11-16.png`.

### Files
files: repo/assets/js/app.js, repo/assets/css/intranet.css, repo/assets/js/copy-index.js, repo/assets/js/copy-text.js, netlify/lib/builtin-copy.mjs, MAP.md, QUEUE.md

### Lane
SMALL

**Closed 22 November 2026:** branch merged at `7d0c455f`, shipped in Connect pass 5 (merge `c2eb1043` at main, pushed; pass 5 verified live 21 November 2026).
## QOL-ANN-FIND · A find box on the member Announcements page

### Why
The member Announcements page (`#/announcements`) listed every director post and
leaders-list email in full with no way to find one, while the admin pane for the
same content has had a Find box all along. QOL audit, 16 November 2026
(`~/workspace/QOL-AUDIT-2026-11-16-CONNECT.md`, item 5); Nicholas ruled BUILD
the same day.

### Build
Built on branch `connect-qol-announce-find-2026-11-16` (off main `1142bee`):

1. `renderAnnouncements` draws the admin pane's find box (the same `.adm-find`
   field, the same words) at the head of the stream card, and the stream
   redraws from the held rows as the member types — the admin pane's
   `anaDraw()` pattern, with the input outside `#ann-all` so a redraw never
   takes the member's place in the box. Announcements match on title + author
   + the plain text of the body; leaders-list emails match on subject +
   author + summary (`annStreamText`).
2. The words carry member-side keys (`app:announcements:find`,
   `app:announcements:no-matches`): the pane's `app:ana:*` keys live in the
   ADMIN-TEXT region, which the publish split strips from the member bundle,
   and the fold refuses a key used on both sides of it.
3. The pane's Type filter was NOT carried over. Its values are the composer's
   placement types (post / banner / pop-up); this stream drops banners,
   shows pop-ups as ordinary posts, and holds the leaders-list emails, which
   have no value in that list. The ruled scope was the find box; a
   member-side type vocabulary would be new machinery.
4. A query nothing matches draws "No Matching Announcements."; the stream's
   own empty state ("No Announcements Yet.") is unchanged. A small
   `.ann-findbar` rule set in intranet.css gives the field its row.

### Accept
- Seeded-rig proof (demo member; 3 posts + 1 leaders-list email): the stream
  shows all four; "retreat" narrows to the two retreat posts; a body-only
  word ("sledding") finds its post; a newsletter subject word ("drivers")
  finds the email; clearing restores all four; "zzzzz" draws "No Matching
  Announcements."; the box keeps focus across redraws; phone width renders;
  no page errors. 16/16. Handoff:
  `~/workspace/CONNECT-QOL-ANNOUNCE-FIND-HANDOFF-2026-11-16.md`.
- Bundle gate 196/0; suite_newsletters 84/0, suite_notice 29/0,
  suite_opens 101/0. The fold passes, leak audit clean over 174 files.
  suite_search was not run: it drives a generated preview file a fresh
  worktree does not have (pre-existing, environmental).
- Full check not run — it is the merge-time gate. The two new copy keys are
  registered by the fold, so the standing coverage-baseline item may move
  by them at the merge pass.

### Files
`repo/assets/js/app.js` — `renderAnnouncements`, `annStreamText`
`repo/assets/css/intranet.css` — `.ann-findbar`

**Closed 22 November 2026:** branch merged at `1d077176`, shipped in Connect pass 5 (merge `c2eb1043` at main, pushed; pass 5 verified live 21 November 2026).

---

## EV-SIGNUPS-VIEW · The event sign-up roster: an admin view in the sheet's arrangement, and the contact's two roster emails

**Directed by Nicholas, 16 November 2026. Built the same day on branch
`connect-event-signups-view-2026-11-16`; joins the next Connect pass. Not merged, not pushed.**
**Lane CAREFUL · overnight: NO · owner: this build**

### Why
On the events sign up, there was no option for an admin to view easily who signed up for
what, and an event's contact person heard nothing about who had signed up unless they went
and looked. The organisation's own sign-up sheets lay the answer out as one row per slot in
date and time order, with the name in the row.

### Build
1. **Admin › Events › Sign-Ups** (`adminEventSignups`): pick an event and read its roster in
   the sheet's arrangement — Date | Time | Role | Name, one row per slot, empty places as
   rows with no name — drawn from the volunteer sign-up records through volunteer.mjs's own
   layout, contact and names (exported, not copied). Events with an outside sign-up link keep
   no list in Connect; the "Not Interested" preference counts without names by design and is
   never a roster.
2. **The roster emails** (migration 067, registry kind `ev_roster` beside `ev_cancel`): the
   event's contact person is sent the roster 24 hours before the event starts and again
   1 hour before, each drawn at claim time from the sign-ups as they stand then. A sweep
   keeps the pair true (the dedupe key carries the start, so a reschedule re-times both);
   a cancelled or ended event sends neither. Timing rule: a pair is queued only while its
   send times are still ahead — inside the 24-hour window the event gets the 1-hour email
   only; inside the final hour, neither.
3. **Settings, both levels.** Site-wide (super admins, in the Sign-Ups pane): the pair's
   switch — off until an admin switches it on, the volunteer/reminders doctrine — and
   whether they are on by default. Account level (My Account, beside Email Reminders): the
   contact's own choice; no stored choice follows the site default. The site switch wins:
   off site-wide, no account choice sends anything. Neither save asks why.

### Accept
- Bundle gate 196/0; suite_mailregistry green with 32 kinds and the `ev_` family.
- On a seeded rig: the pane's table matches the sheet's arrangement for a test event; the
  sweep queues both emails at start−24h and start−1h; the claim draws the list as it stands
  at claim; the account choice off and the site switch off each suppress the pair.
- Full check is the merge-time gate and was not run on this branch.

### Files
`netlify/database/migrations/067_event_roster_mail/migration.sql` ·
`netlify/lib/mailkinds.mjs` · `netlify/actions/events.mjs` · `netlify/actions/mail.mjs` ·
`netlify/actions/volunteer.mjs` · `ops/suite_mailregistry.mjs` ·
`repo/assets/js/app.js` · `repo/assets/js/pages/events.js` · generated copy/map files

### Watch
The roster pair is created by sweeps on event saves, settings saves, the Sign-Ups pane and
the sender's check/claim — an event nobody touches still gets its pair at the claim head's
global sweep. The site switch starts OFF: after this pass publishes, a super admin turns
Roster Emails on in Admin › Events › Sign-Ups before any contact is emailed.

**Closed 22 November 2026:** branch merged at `252110a2`, shipped in Connect pass 5 (merge `c2eb1043` at main, pushed; pass 5 verified live 21 November 2026). The one step left is the site switch named in the Watch above: a super admin turns Roster Emails on in Admin › Events › Sign-Ups before any contact is emailed, which is Nicholas's.

---
## OWED-5a · The `Deadlines` month layer belongs to nobody

**Ruled Keep, 15 November 2026 — recommendation accepted.**
**Size unknown until it is ruled · Lane CONTENT then CAREFUL · overnight: NO · owner: unassigned**
**Recorded 11 August 2026 by Addendum F. It is not being built by accident — it is unowned, and
this row exists so nobody assumes somebody else has it.**

### Why
The month view has four layers. `Events` has records. `Weekly Meetings` gets them from **WM-1**.
`Peer Support Groups` gets them from **PSG-1** and **PSG-2**. **`Deadlines` has no records, no
spec, no decision and, until now, no queue row** — it toggles on and adds nothing, which reads to a
member as a broken control.

### Build
**Nothing yet. It needs a ruling first, and the ruling is not a design question — it is "what is a
deadline on this site?"** Candidates nobody has chosen between: a training due date · a start-of-year
checklist date · a GSSF or funding submission date · a shift or sign-up cut-off · something authored
by hand per year. **Until that is answered there is nothing to estimate.**

The bounded interim, if he wants the control honest before the ruling: **hide the chip when the
layer has no source**, the way an empty section is hidden elsewhere on the site.

### Accept
- Whichever way it is ruled: turning the layer on either draws records, or the chip is not there.
- `grep -n "EV_LAYERS" repo/assets/js/app.js` — no layer renders a chip with no source behind it.

### Files
`repo/assets/js/app.js` — `EV_LAYERS`, `evMonthItems()`, `evChipsHtml()`

### Watch
`out/night/REPORT-G.md` owed item 5 named three empty layers. Two of them now have owners. **This is
the third and it is the one that would have been absorbed silently.**

---


## HOME-BANNER-RESTORE · the welcome banner is back for everyone

### Why
Pass 5 published on 20 November 2026 with QOL-HERO-FOLD live. The same
evening Nicholas opened Home, found the welcome banner (“Welcome to
Badger Supports Connect”, with its photo) gone — the fold working exactly
as built, for a member who has finished the walkthrough — and directed:
restore it. This entry reverses QOL-HERO-FOLD; the 16 November ruling is
superseded by his 20 November instruction.

### Build
Built on branch `connect-home-banner-restore-2026-11-20` (off main
`c2eb1043`, the pass 5 merge):

1. `renderHome()` in `repo/assets/js/app.js`: the `walkDone()` choice is
   removed — the full `.home-welcome` banner (photo band, greeting line,
   `home:heroTitle`, `home:heroText`, People and Links buttons) paints for
   every member again, byte-for-byte the pre-fold banner. The `greetLine`
   factoring stays; no copy added, removed or reworded.
2. `repo/assets/css/intranet.css`: the `.home-greet` rules added by the
   fold are removed; nothing else touched.
3. `MAP.md` regenerated.

### Files
`repo/assets/js/app.js` — `renderHome()`; `repo/assets/css/intranet.css` —
`.home-greet` removed; `MAP.md` — regenerated; `QUEUE.md` — this entry.

**Folded into pass 6, 21 November 2026** (merge `f0ca0033`), on Nicholas's
decision of 00:35 CST that both pass-5 fallout fixes join the next Connect
pass. It publishes with pass 6.

**Closed 22 November 2026:** branch merged at `f0ca0033`, shipped in Connect pass 6 (merge `a1bcc9de` at main, pushed; pass 6 published 01:54 CST 21 November 2026, publisher log EXIT STATUS: 0, proven live).

---

# PRIORITY 2 · WEEKLY MEETINGS

Two items stood here — WM-1 and GOAL-GRACE. Both closed in Session 13 (11 November 2026) and were
moved to *Completed and archived 13 November 2026* in the Retired section in the records cleanup of
13 November 2026; their full text is in `Admin/_archive/QUEUE-before-cleanup-2026-11-13.md` and in
git history. The 11 August 2026 ruling this section carried — Weekly Meetings is a section on the
Events page, not its own destination — stands recorded in WM-1's archived entry.

---

# DIRECTED 13 NOVEMBER 2026

# DIRECTED 16 NOVEMBER 2026

## CH-REFRESH · Change History entries read as plain language

**Directed by Nicholas, 16 November 2026.** His example of the old face: "An event hidden or shown — Id: evd52571ce10 and 1 more — Luke Schmaling set the id to evd52571ce10. / Luke Schmaling set the token to [not stored]. / Previous value was not recorded." His direction: a button that shows the additional information, the event name matched, the entry described, without a lot of database compute or Netlify cost.

**Built on branch `change-history-refresh-2026-11-16`; joins the next Connect pass. No merge, no push.**

### Why
A row's face was composed from the stored request body, so identifier and credential fields ("id", "token") headlined entries and the two-outcome label ("hidden or shown") never resolved to what actually happened.

### Build
1. Each entry's face is one plain-language description — who, what happened, to which named thing, when — derived only from what the row stores; where the record cannot support a claim, the face says only what it can.
2. A **Details** button on every entry opens the full technical record exactly as it read before — every field line, ids, "[not stored]" values, the unrecorded-previous note, the view-rule buttons and the Technical details fold, unchanged.
3. Names are matched with ONE batched lookup per history read: the page's distinct targets resolve to display names (event name for events, the person's name for people) in a single statement inside the existing `adminEdits` read; no per-entry queries, no new stored data, no extra function call, nothing written at read time. An unresolved record falls back to its id.
4. The Recognition history card carries the same description.
5. "[not stored]" values never surface on a face; who/when audit content unchanged; no access widened.

### Accept
- The edit-log suite (`ops/p5_editlog.mjs`) passes, and reads still leave no trace.
- On a seeded rig, an event hide entry's face reads as the actor hiding the named event; its Details show the former field lines unchanged.
- The bundle gate passes.

### Files
`netlify/functions/api.mjs`, `repo/assets/js/app.js`, `repo/assets/css/intranet.css`, `QUEUE.md`

**Lane STANDARD · overnight: yes**

**Closed 22 November 2026:** branch merged at `91b7cd80`, shipped in Connect pass 5 (merge `c2eb1043` at main, pushed; pass 5 verified live 21 November 2026).
---

# DIRECTED 16 NOVEMBER 2026 — QUALITY OF LIFE

## QOL-YOURS · A "Yours" list on Events — the events you are signed up for

**Why** | No one place listed the events a member is signed up for; the only way to check was opening each event. (Three-site QOL audit, 16 Nov 2026, Connect item 2.)
**Build** | 1. A `yours` scope on the Events list at `#/events/yours`, LIST ONLY like `signup`, `past` and `hidden`. 2. It reads Connect's sign-up records only — `e.vol.mine`, the member's active `vol_signups` count the server attaches to each event. 3. A Yours button in the list foot, before Previous Events, not drawn on the list it opens. 4. Its own empty state: "No Sign-Ups Yet" / "Events you sign up for in Connect will show here."
**Accept** | Bundle gate 196/0; suites series 40/0, volunteer 104/0, endcancel 38/0, volfollow 45/0, psg 51/0. Rig walk on the folded preview: a member with a seeded sign-up sees that event in Yours; an external-link event whose sign-up link the same member pressed stays absent; a member with no sign-ups sees the empty state; zero page errors.
**Files** | files: `repo/assets/js/pages/events.js`, `repo/assets/js/app.js`, `gates/routes.json`, and the fold's regenerated copy files and MAP.md.
**Lane** | STANDARD

**His correction, 16 Nov 2026 (18:11 CST), governs:** the press record is NOT a sign-up. An event whose sign-up lives on a spreadsheet keeps no record in Connect, so it never appears in Yours, and no placeholder stands in for it. There is no RSVP record type in Connect; `vol_signups` is the one in-Connect sign-up record.

**Status: BUILT 16 Nov 2026** on branch `connect-qol-yours-events-2026-11-16`, awaiting the next Connect pass. Not merged, not pushed. Handoff: `~/workspace/CONNECT-QOL-YOURS-EVENTS-HANDOFF-2026-11-16.md`.

**Closed 22 November 2026:** branch merged at `432dad26`, shipped in Connect pass 5 (merge `c2eb1043` at main, pushed; pass 5 verified live 21 November 2026).
## QOL-RESLINK · A resource can be linked to — Copy Link on the resource cards, and the `#/resources/r/<id>` address

**Ruled BUILD, 16 November 2026 (QOL audit, Connect item 3). Built the same day on branch
`connect-qol-resource-link-2026-11-16` — joins the next Connect pass; not merged, not published.**
**Lane CAREFUL · overnight: NO**

### Why
A Finder address carried only the category and the search words, so a member who found the right
resource could not send it to anyone. Event cards already had a share control that copies a link;
resource cards had none.

### Build
The Events share pattern, carried over whole. Every resource card — and the Additional Details
dialog, where Events also puts its share control — gains a **Copy Link** control beside Suggest an
Update. It writes a link of the form `#/resources/r/<id>`: on a touch device with a share sheet it
opens the sheet, otherwise it copies and answers with the same "Link copied." toast Events uses,
and if the copy itself fails it shows the link in a box to copy by hand, as Events does. A super
admin copying a hidden resource's link is told the link opens only for people who can already see
that resource. Six new strings, all through the copy system (`find:share:*`).

The address opens the Finder with that resource expanded: the card is drawn even when it sits past
the first page of results, its "Badger Supports Resources" fold is opened when it lives there, the
card carries the `rs-here` ring, and its details dialog opens. A resource that no longer exists, or
that the member cannot see, opens the Finder normally — no dialog, no error. A followed link is not
kept as the Finder's remembered address, so the tab's return state stays the plain Finder.

### Accept
- Bundle gate standalone: 186 ok, 0 fail; build-public leak audit clean.
- `ops/suite_search.mjs`: 49 passed, 0 failed.
- Seeded rig proof, 14 of 14: the card's actions read Copy Link then Suggest an Update; the press
  puts `…/#/resources/r/badger-supports-housing-hub` on the clipboard and shows "Link copied.";
  `#/resources/r/guts-study-skills-appointments` (past the first results page) opens that
  resource's dialog with its card drawn and ringed, the list extended to show it; the folded
  `#/resources/r/badger-supports-peer-support-groups` opens its fold and its dialog;
  `#/resources/r/no-such-resource-xyz` opens a plain Finder with no dialog; no page errors.
  Screenshots: `~/workspace/shots/connect-qol-resource-link-*-2026-11-16.png`.

### Files
`repo/assets/js/app.js` — `resShareBtnHTML`, `findShareResource`, `findDeepArrive`, the `/r/`
segment in `renderFinder`; `repo/assets/css/intranet.css` — `.rs-copybtn`, `.rs-share-fb`;
copy fold outputs `repo/assets/js/copy-index.js`, `repo/assets/js/copy-text.js`,
`netlify/lib/builtin-copy.mjs`.

### Watch
The other card renderer, `resCardHTML`, serves a separate module page, not the Finder, and was
left untouched — if that page ever needs the same control it is a separate ruling. The seed data
holds no hidden resources, so the hidden-resource line on the share is code-matched to the Events
twin but was not rig-proven. The six new copy keys raise the copy count the merge-time full check
measures; the coverage baseline ruling already standing covers that conversation.

**Closed 22 November 2026:** branch merged at `a921f78d`, shipped in Connect pass 5 (merge `c2eb1043` at main, pushed; pass 5 verified live 21 November 2026).

---

# PRIORITY 3 · PEER SUPPORT GROUPS

Five items stood here — PSG-1 to PSG-5. All five closed in Sessions 12–13 (11 November 2026) and
were moved to *Completed and archived 13 November 2026* in the Retired section in the records
cleanup of 13 November 2026; their full text is in `Admin/_archive/QUEUE-before-cleanup-2026-11-13.md`
and in git history. **The correction of 11 August stands: there is no lead peer facilitator across
all five groups.** Above the group leads sits the W&S team and nobody else. A line in a meeting
record is a fact about that meeting, not an org chart.

---

# PRIORITY 4 · THE WIZARDS

**Start of Year first — it has a deadline.** Then Settings, then the rest.

---

## WIZ-5 · Roster Import · Area Card · Training Assignment wizards

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**Blocked 6 Oct 2026 by its dependency:** its own row says build it after the area cards land (SITE-1, Batch 5, not built).

**Sweep, 5 Oct 2026 (addendum 9, Part B, Batch 4 — weekly meetings, peer support groups and the wizards):** Roster Import / Area Card / Training Assignment wizards · *PARTLY* · still owed: Area Card wizard not found (apOpenWizard is Add An Account) The sweep's evidence: app.js impOpenWizard() (50653), trnOpenAssign() (45139) on shared wizard.
**Size 2 d total · Lane CAREFUL · overnight: yes · Decision D37**

Three more sparkles, same component, same rules. Build after the area cards land (SITE-1).

### Accept
Per wizard: every field the form has; identical error strings on both surfaces; keyboard only.

### Files
`repo/assets/js/app.js`

---

# PRIORITY 5 · DEFECTS THAT REACH A MEMBER

Confirmed against the code on 11 August 2026, not carried forward from a document.

---

## DO NOT RE-OPEN — seven defects that read OPEN and are closed
**The most important finding of this rebuild, 11 August 2026.**

`DEFECTS.md` is written in five dated strata. **Every later stratum closes an earlier row by adding
a new paragraph or table underneath it — never by editing the row it closes.** So seven rows still
say **OPEN** in their own table while a section further down closes them. The file even diagnoses
the cost itself: of N-2 it says *"The row above was stale for a day and was re-investigated
twice."*

**A queue rewrite that reads that file top-down re-opens seven closed defects.** This one did, on
the first pass, and these four items were written and then withdrawn.

| Row | Reads | Actually |
|---|---|---|
| **N-2** · nobody can see who signed the AI policy | OPEN | **CLOSED 9 Aug** by LEGAL-B. `adminNoticeStatus`/`adminNoticeCsv` are `docId`-scoped; `content.mjs` says so in its own header. Proved empirically — `ai-use` returns `4ffd72fa408f…`, `legal` returns `a432edc6ea41…` |
| **N-11** · the sanitiser drops every attribute | OPEN | **CLOSED 9 Aug**, same dispatch that armed it. `sanitize.mjs` carries `ALLOWED_CLASSES = new Set(["ai-sub"])` through `safeClass()`; the Mock mirrors it. The complete class set across `ai-policy.json` and `legal.json` is exactly `{ai-sub}` — the allowlist is **complete, not merely present** |
| **N-13** · the Mock skips the image size check | OPEN | **CLOSED** by dispatch IMAGES. Verified here: `IMG_MAX_CHARS` appears 11× in `app.js` and is passed as the crop budget. The stale constant was the real half — the server was raised 45,000 → 260,000 and the Mock's copy never was |
| **N-14** · the privacy notice is silent about Instagram and Meta | OPEN | **CLOSED 9 Aug.** Notice v2.0 was adopted — **he pressed `adminAdoptShippedNotice` himself.** §3 "Instagram and Other Third-Party Technology" is live and members have been re-prompted |
| **N-8** · "Read the policy" over an external link | OPEN | **CLOSED by his ruling, 10 Aug — keep it.** It reads correctly on the compliance track, where most of the links are. **Not a defect. A decision. Do not re-raise** |
| **D-A** · the two sign-in paths have drifted | OPEN | **CLOSED.** Stated eleven lines below the row that reports it |
| **N-6** · a real name in `repo/modules/compliance.json` | OPEN | **CLOSED 10 Aug — he ruled: leave both names.** It is an attribution, not training content. **A second real name, `Val Donovan`, sits in the same block.** This is a **knowing, recorded exception to site rule 5** — he has seen it written down. Do not "fix" it |

**The standing rule that follows:** before opening any row in `DEFECTS.md`, **read to the end of
the file** for a later stratum that closes it, then check the code. Two of these seven were
re-investigated twice before anyone noticed.

---

# PRIORITY 5b · COMPLIANCE — the ones with an outside obligation

**These are not preferences. Each has somebody outside the organisation behind it.**

# PRIORITY 5c · BEFORE `repo/` GOES PUBLIC

**One battery, run once, before the GitHub repository is made public.** From `AUDIT-CHECKS.md`,
which is live.

## PUB-1 · The pre-public battery

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**Sweep, 5 Oct 2026 (addendum 9, Part B, Batch 7 — build, deploy and documents):** Pre-public battery · *NOT BUILT* · still owed: Run and report the five checks (history secret scan, PII/trademark, tier vocabulary, headers, CSP hashes). The sweep's evidence: No secret/history scan in ops/audit.mjs (grep empty) and no pre-public report tool in ops/ or tools/; security headers and CSP-hash steps not done.
**Size 1 session · Lane CAREFUL · overnight: yes to run, NO to act on what it finds**

| # | Check |
|---|---|
| 1 | **Secret scanning over the built output AND the full git history.** History, not just the tree — a key removed in a later commit is still public |
| 2 | **The PII, roster and trademark battery** — real names, addresses, phone numbers, UW marks, Bucky |
| 3 | **Tier vocabulary leaking into the member bundle** — needs a ruling on how much is acceptable |
| 4 | Security headers, and the gap between the site's headers and the function's responses |
| 5 | CSP hashes computed at fold time — **C9 must land first** |

**This is the item DEF-11 feeds.** DEF-11 installs the hook and clears the eight files; PUB-1 is
the sweep that says whether anything else is there. **Run PUB-1 before he makes the repo public,
and give him the findings rather than acting on them** — two real names in `compliance.json` are
already a knowing exception, and this battery will flag them again.

### Accept
- The report is a list with counts, not a verdict. **"Clean" is not an acceptable output; a number
  is.**
- Git history is scanned to the first commit.
- Every finding names the file and the line, and says whether it is already a recorded exception.

### Files
`ops/` · `tools/precommit_check.py`

**Session 14, 11 November 2026 — not run.** Check 5 cannot be run: it needs CSP hashes computed at fold time, and C9, which the table says must land first, stands in no entry in this file and in no shipped source — no `sha256-` hash stands in `repo/index.html` or `netlify.toml`, and the fold computes none. The battery stays whole rather than reporting four-fifths of itself as the battery; it runs when C9 lands or when he rules the fifth check out of scope.

---

# PRIORITY 5d · WORDS ON THE LIVE SITE THAT ARE WRONG

**From the UI audit of 8 August. Every one of these is visible to a member today.**
Lane CONTENT throughout. **The two typos and the test artifact are his own wording — show him
before changing anything he wrote.**

| # | What | Size | Overnight |
|---|---|---|---|

### The trap that catches CON-3, CON-6 and every quiz edit
**`netlify/lib/builtin-content.mjs` is GENERATED, and for an unpublished module it is the only
copy of quiz feedback a browser can reach.** Editing `repo/modules/*.json` alone changes nothing a
member sees. **Regenerate it, or the edit looks applied and is not** — the same shape as editing
`preview/` instead of `repo/`.

### Why the tone measurement cannot run yet
`scripts/audit_tone.py` lives only inside the `guiding-hand-copy` skill, is not in the repo, and
**crashes on this tree**: it expects `explain`/`explainWrong` where the repo's schema is
`why`/`whyWrong`, and `skills-guide.json` is mid-migration — **18 items on the new shape, 22 on the
old.** Fix the schema first or drop the before/after requirement. **Do not report a vacuous
measurement as a pass.**

---

# PRIORITY 6 · THE SITEWIDE PATTERNS

**The events page is the pattern's first home. The director area cards are its second.**
His instruction: take the design lessons from events and spread them.

---

## SITE-1 · Director area cards

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**Sweep, 5 Oct 2026 (addendum 9, Part B, Batch 5 — the partly built site-wide patterns):** Director area cards pattern · *PARTLY* · still owed: Pencil, pop-up fields, sliders, hide/recover, yours-first, sparkle. The sweep's evidence: Area cards carry ownership accents and areaEditor(id) exists (app.js); no round pencil, hide-with-recover list, yours-first sort or quick sliders found.
**Size 1 d · Lane CAREFUL · overnight: yes · Decisions D61–D68**

### Build
Apply, to the area cards, every pattern the events card now carries:
1. **Colour is ownership** — the same seven colours, the same resolution function as EV-8.
2. **The round pencil, top right, 44px, directors only.**
3. **Edit in a pop-up**, not a panel that expands underneath.
4. **One row per field** in that pop-up, 168px label column.
5. **Quick sliders on the card** for the two states that matter most on an area card.
6. **Hidden, never deleted**, with a recover list.
7. **Yours first** — a director's own area sorts to the top.
8. **The ✨ sparkle** in the bottom toolbar of the edit pop-up (WIZ-5).

### Accept
- The colour function is EV-8's; grep proves there is not a second one.
- A member sees no pencil, no sliders.
- Escape closes the pop-up and focus returns to the pencil.
- Hide an area card, restore it, and its fields are intact.
- A W&S director's own area is first in the list; a super admin sees the default order.
- Screenshot at 1280 and 390.

### Files
`repo/assets/js/app.js` · `repo/assets/css/intranet.css`

**Session 14, 11 November 2026 — grounding sought before building, and the item is not buildable from this tree yet.** Decisions D61–D68, which the heading names as its authority, stand in no document this tree holds: `docs/DECISIONS.md` and `docs/EVENTS-DECISIONS.md` were searched, and the events prototype set (`out/night/`) is not in the tree. What the code holds today: the area pages' cards (`areaCardHTML`) with an inline expanding editor (`areaEditor`, folded rows), and the Home directorate cards carrying the ownership accent — no round pencil, no pop-up editor, no quick sliders, no hide-with-recover, no yours-first sort, matching the sweep's evidence. Building the eight patterns without the decisions would be inventing them; the item waits on the decisions or the prototype being brought into the tree. WIZ-5 stays blocked behind it.

---

# PRIORITY 7 · THE DESIGN ELEVATION REMAINDER

E0–E5 are **built and live** (proved by code and by git, 11 Aug 2026 — recorded in `RUN.md` §Retired, a file deleted in August 2026; `archive/INDEX.md` says where it went).
E6–E10 are open. They run as a continuous loop, one surface at a time.

---

# PRIORITY 8 · THE BUILD-OUT

---

## Q16 · The content table

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**His decisions of 24 Oct 2026 (merged the same day; see the section of that name at the end of this file):** still held. PLAT-C1 and PLAT-C2 do not depend on it, and "everything editable" authorizes no content table, schema rewrite or second CMS.

**Sweep, 5 Oct 2026 (addendum 9, Part D — held):** The content table · *NOT BUILT* · still owed: Content table and migration if still wanted. · *held: needs a preview or a boundary ruling first* The sweep's evidence: netlify/database/migrations 001-022 has no content table; content lives in kv overrides. **overnight: no** — held for his yes (Part D).
**Size 1–2 sessions · Lane CAREFUL · overnight: yes**

## Q17 residue · Prove editability reached attributes and server strings

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**His decisions of 24 Oct 2026 (merged the same day; see the section of that name at the end of this file):** this proof is part of PLAT-C2's inventory, and it still comes first.

**Size half a session · Lane CAREFUL · overnight: yes**
Every text a person reads is editable — **including attributes and strings the server emits.**
Unproven, not unbuilt. Verify before building anything.

## Q18 · Navigation and dead destinations

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**Sweep, 5 Oct 2026 (addendum 9, Part B, Batch 5 — the partly built site-wide patterns):** Navigation and dead destinations · *PARTLY* · still owed: Sweep of remaining dead destinations. The sweep's evidence: redirectRoute exists and gates/route_manifest.mjs checks the manifest; wellness-practice is gone; broader dead-destination sweep not evidenced.
**Size 1–2 sessions · Lane CAREFUL · overnight: yes**

## Q29 · Competencies, the rest

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**Sweep, 5 Oct 2026 (addendum 9, Part B, Batch 5 — the partly built site-wide patterns):** Competencies, the rest · *PARTLY* · still owed: Remaining lessons B2-B4, badge half, required/optional admin setting. The sweep's evidence: Competencies track poured (22 lessons) with whyWrong arrays; optional flag exists on requirements (is-optional); B2-B4 and badge half not evidenced.
**Size large · Lane CONTENT · overnight: yes**
B1 is live. Remaining: `whyWrong` takes an array parallel to `options` (~5 lines, no migration) ·
B2–B4 lessons · the badge half (blocked, see WAITING) · required-vs-optional becomes an admin
setting.

## Q10a residual · The stale stack in `repo/`
**Size 2 edits · Lane SMALL · overnight: yes**
`legal.json` shipped and 12-month retention shipped (`grep -ci legal.json` = 44). What is left is
the old stack still sitting in `repo/`. Two edits, not a session.

# PRIORITY 8b · THE BLOCKS THAT DO NOT EXIST YET

**Reader-4's finding, 11 August 2026: the four unreconciled 3-August documents carry 77 items, not
the ten that were visible from the index.** These four blocks are the bulk of them. **None of this
is built.** Sizes are honest; each block is several sessions.

## BLK-FIND · The Resource Finder's remaining half

**Retired 15 November 2026 — recommendation accepted (held-specs ruling of 15 November 2026).** The block's full text stands in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md` and in git at `9481476`; its pointer is in the Retired section at the end of this file. One row of its table was ruled Keep and stays here, in full:

| # | What |
|---|---|
| O39 | **The finder has never been measured at 320, 375, 1024 or 1440.** **His ruling of 11 Nov 2026: the measurement is STILL WANTED — not dropped. Session 13B left it open pending exactly this. It runs in the coordinated merge pass, on the merged tree, when Mac load allows, and its result is reported in the merge handoff. EXPLORE-C's Accept carries the same four widths for the finder's rows.** **Measured at the merge pass, 11 November 2026 — closed, no defect found.** The finder was driven on the folded preview of the merged tree (Mock, demo director) at 320, 375, 1024 and 1440, in list and map views (`_run/o39_measure.mjs`, screenshots `_run/o39-*.png`): at every width the document's scroll width equals the viewport width (no sideways overflow), results render (13 rows in the demo store), the map draws 27 pins, O44's line reads "26 campus resources in this list are not on the map." and narrows to the singular under a "food pantry" search at 320, and no page error fires at any width. The only elements extending past the viewport edge are the topics rail's chips, which scroll inside their own rail (`.rf-topics`, overflow-x: auto; its box sits inside the viewport), and the skip link, parked at left:-9999px until focused — both deliberate. **Ruled Keep, 15 November 2026 — recommendation accepted.** |

## BLK-EDIT · Editability, hiding, and the live-edit path

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**His decisions of 24 Oct 2026 (merged the same day; see the section of that name at the end of this file):** "Everything should be editable", and a permitted, valid Save publishes. The rows this item still owes are the floor of PLAT-C2, which extends editing to every category. Its criteria and its absorption of Q15 and Q17 are unchanged.

**Sweep, 5 Oct 2026 (addendum 9, Part B, Batch 5 — the partly built site-wide patterns):** Editability, hiding, live-edit path · *PARTLY* · still owed: Verify each row; orphan report and position-derived keys. The sweep's evidence: Total editability, Hidden text pane, copy-index of events.js (SK3OCT-2) and Admin text exist; most listed rows (H1-H4, F6, V25/26) unevidenced.
**Size 2 sessions · Lane CAREFUL · overnight: yes · absorbs Q15 and Q17's residue**

| # | What |
|---|---|
| G1–G3 | **Hide anything — two documents disagree about whether it exists.** Settle it by grepping before building. **Settled by grep, Session 17, 12 November 2026** — record below. |
| F6 | Most images are still not swappable. **Carried by the open EDITABILITY-SWEEP-2026-11-05 follow-up at PLAT-C2, Session 17, 12 November 2026** — record below. **Ruled Keep, 15 November 2026 — recommendation accepted.** |
| V24 | The 6,000-character text refusal only exists in the Mock. **Built, Session 17, 12 November 2026** — record below. |
| V25/V26 | No orphan report, and keys are derived from position. **Verified open, Session 17, 12 November 2026; the re-key export tool repaired** — record below. **Ruled Keep, 15 November 2026 — recommendation accepted.** |
| O54 | The link-registry migration worklist is `drift.mjs`'s own output. **Worklist measured and standing, Session 17, 12 November 2026** — record below. **Ruled Keep, 15 November 2026 — recommendation accepted.** |

**V24 built, Session 17, 12 November 2026** (commit b4081c4). The Mock's `adminSaveOverrides`
now applies the server's length rules, read off `netlify/actions/content.mjs`'s handler. A text
value is sanitized and truncated at 20,000 — `OV_TEXT_MAX` carries the server's number now, and
its comment states the rule is a truncation, never a `dropped` entry — and the 6,000-character
refusal and the 160-character key drop, neither of them ever the server's, are gone. Three
further divergences in the same handler, found while fixing the named one, are corrected with
it: links, icons and styles are refused by name over 2,000, measured on the form that would be
stored (a style map as its JSON) and stored in the server's form; theme values are stringified
and refused by name over 2,000 before the contrast check. Proof: `ops/p17_storedtext.mjs` §4e
lifts both halves' text, group and theme loops and runs one corpus — 7,000 characters stored
whole by both, 25,000 truncated to 20,000 by both with nothing dropped, a 200-character key
kept, the 2,000 boundary exact, a style map refused as measured — 587 passed, 0 failed; the
narrowed check (sixfeatures, editlog, backup, matrix, safety, public) is green, the tier matrix
3,818/0 among it. §4e runs the Mock's text loop with the server's sanitizeHTML as its named
environment, app.js's own being DOMParser-based and unable to run in Node; the length rule is
what is compared. One difference was seen and deliberately left: the legacy blank reading (the
Mock skips a blank legacy text value; the server stores it) is C5-1's recorded ground, not a
length rule.

**G1–G3 settled by grep, Session 17, 12 November 2026.** Hiding exists, and its shape is now
stated from the code rather than from either disagreeing document: blocks hide end-to-end — the
overrides document carries `blocks.hidden`, `editor.js` applies it at load (`applyHidden`,
`data-edit-hidden`) and the editor's View menu carries a "Hidden blocks" panel — and text is
found again by the "Hidden text on this page" pane (`hiddenTextScan`), which lists text hidden
by any mechanism so it can be revealed. There is no general hide-any-element control beyond
blocks and blanking a text value, and the three sub-rows' individual asks do not survive in any
document the tree holds, so nothing further is buildable from this record. Whichever document
said hiding does not exist is the wrong one.

**V25/V26 verified open, and the re-key export repaired, Session 17, 12 November 2026**
(commit e1851b6). Both halves of the claim still hold in the shipped code: `autoKey()` (app.js)
mints a wording key from the element's DOM path on its route ("auto:" + route + path), so a
render change orphans the stored override silently, and no report lists the orphaned keys —
`ops/override_keys.mjs`'s own header (IMP-1, 11 August 2026) says exactly this. The export half
of Nicholas's ruling on it (export every key against the current front end, then give every
spot a permanent key) exists but could not run: its route sources still named
`gates/spacing.mjs`, cut 18 August 2026 (b16c67a), which `parseGateRoutes` read
unconditionally, and the surviving gate files now spread `...adminRoutes()` into their ROUTES,
which its parse-not-import evaluation could not resolve. Both are repaired — spacing.mjs is out
of the source list and the evaluation is handed the real `adminRoutes` from
`gates/routelist.mjs` — and a narrowed run (`OK_ROUTES=#/home`) completed clean: derivation read
138/131/37 entries, union 148 routes, 5 `auto:` keys on the one route, no page errors; the
narrowed outputs were removed, a one-route map not being the export. The full export was not
run; it stays SWP-35's open decision, and the re-key itself (permanent keys in place of DOM
paths, with the alias path `keyFor`/`aliasOf` in editor.js as the migration bridge) is not
built. V25's orphan report is the export's other half and waits on the same decision.

**O54's worklist, measured, Session 17, 12 November 2026.** `gates/drift.mjs` runs in the
check and its registry findings are the standing migration worklist, as this row says: 54
findings (17 P1, 37 P2) on this tree. The build-owned core is three P1 [literal] groups —
`brand-style-guide`, `report-a-concern` and `governing-documents` still written out as literals
across app.js and the jobaids/training/contacts/report module files; the [unregistered] P1s
need registry entries, which is a data decision, and the P2 [authored] rows are the gate's own
instruction to take them to the author. Nothing was migrated this session; the list above is
current, and the migration is a follow-on build against it.

**H1–H4, O52, O53 not settleable from the surviving record, Session 17, 12 November 2026.**
Their one-line titles are all that survives (the same Batch 5 loss recorded under BLK-FIND):
no document in the tree, the archived outstanding inventory, or this file's history expands
which code live edits should reach (H1–H4), which rows block operations fail on or what
"recorded" hiding was measured against (O52), or which moved controls lack signposts (O53).
They stay on this table, marked, for Nicholas to re-state or retire. **F6** is not lost the
same way: image swapping's open remainder is carried by the EDITABILITY-SWEEP-2026-11-05
follow-up at PLAT-C2's entry, which is where it will be built or closed.
## BLK-ROUTES · The route lists disagree with each other

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**Sweep, 5 Oct 2026 (addendum 9, Part B, Batch 5 — the partly built site-wide patterns):** Route lists disagree · *PARTLY* · still owed: Action to tier table from the code; V37, V40. The sweep's evidence: gates/route_manifest.mjs and route-exemptions.json enforce the manifest; wellness-practice removed; no written action-to-tier table found.
**Size 1 session · Lane CAREFUL · overnight: yes**

| # | What |
|---|---|
| O65 | **The five ROUTES lists agree on 8 routes out of 48.** **Built in its admin half and closed on evidence, Session 17, 12 November 2026** — record below. |
| V36 | `#/module/wellness-practice` is dead and double-counts Home. **Closed on evidence, Session 17, 12 November 2026** — record below; one residue rides with V40. |
| O64 | **No written action→tier table**, and CLAUDE.md's count is disputed. **Closed on evidence, Session 17, 12 November 2026** — the table is MAP.md §4 and the count is 347; record below. |
| V37 | `parity.mjs`'s untiered check is a tautological false. **Built, Session 17, 12 November 2026** — record below. |
| V40 | `editable.mjs` counts unkeyed elements as editable on an unverified assumption. **Assumption verified false for a named set, Session 17, 12 November 2026; the gate rework is scoped below, not built** — record below. **Ruled Keep, 15 November 2026 — recommendation accepted.** |

### The count, settled here
**CLAUDE.md says 62 tiered actions. `OUTSTANDING` measured 81. This session counted 63 action keys
in `api.mjs`.** Three numbers, none of them agreeing. **Write the action→tier table once, from the
code, and make every document quote it** rather than carrying its own number.

**Settled, Session 17, 12 November 2026 — the count is 347, and the table already exists.**
Measured on this tree two independent ways that agree exactly: MAP.md's generated count (347
backend actions, §4 carrying the action→tier table itself, imported from
`netlify/functions/api.mjs` and cross-read from the source, regenerated by
`tools/make_map.py` and held by the map gate) and a fresh scan of the route tables — 347
declared action keys, all 347 tiered (public 48, user 80, admin 120, super 98, area 1), none
untiered, none tiered-but-outside-a-table. The three disputed numbers were each counting
something narrower or older; no live document carries a competing count today (the 62/81/63
figures survive only in archived queue copies). O64 is closed: MAP.md §4 is the one table, and
any document needing a count quotes it.

**V37 built, Session 17, 12 November 2026** (commit 370073f). The claim was exact, and
`gates/parity.mjs` admitted it in its own comment: the untiered check filtered `inGs` for
actions with no tier, but `inGs` is built by a regex that only matches an action declaring a
tier, so the filtered set was empty by construction. Parity now collects every declared action
key from the route tables — each `netlify/actions` file's exported `*Routes` object and
api.mjs's `ROUTES` — by a brace-counting scan that reads keys only at a line start, and the
untiered check reads that set; a self-check reports any tiered action the scan missed, so a
miscount is a finding rather than silence. The line-start rule is load-bearing: on the scan's
first run it collected two comment mentions as actions (`slots` in formwords.mjs,
`completeFrom` in spill.mjs, both `name: {` shapes in prose between entries). Proof, the SWP
lane's shape: on the real tree parity reports its baseline (0 P0, 0 P1, 2 P2 — no untiered
actions, all 347 tiered actions found by the scan); on a copied tree with one untiered action
planted in a route table, parity reports P0 naming it (`zzUntieredProbe`). This was Q17's
residue as BLK-EDIT's classification carried it; it is closed here.

**V36 closed on evidence, Session 17, 12 November 2026.** `gates/routes.json` carries the
address's removal note in terms (removed 4 September 2026: no module with this id anywhere in
repo/, a typo or something removed before this package's history, V36 named in the note), the
address is out of the manifest, and `route_manifest` runs clean in tier 1 — nothing walks it
as a route or counts Home under its name. One residue, the note's own observation:
`gates/editable.mjs` keeps its own copy of this address — and of `#/module/programs-playbook`,
`#/module/bizdev` and `#/module/governance`, the same removed set — in its hand-kept ROUTES
array and still walks them. That residue belongs to V40's rework of the same file, below, and
is recorded there so it is not lost.

**O65 closed on evidence, Session 17, 12 November 2026.** The halves of this item have
different answers, and the shipped code states both. The admin halves are unified:
`gates/routelist.mjs` reads `gates/routes.json` once and every gate takes its admin addresses
from `adminRoutes()` — measured working this session, when `ops/override_keys.mjs`'s route
derivation read 138/131/37 entries out of ux3/rules/editable with the spread resolved. The
member halves remain hand-kept per gate **deliberately**: routelist.mjs's header records the
reason — the gates drive deliberately different member sets, and collapsing those "would be a
coverage change wearing a refactor's clothes". The "8 of 48" agreement figure described the
pre-unification lists; the part of it that was a defect (five hand copies of the admin
addresses, each free to go stale) is built, and the part that remains is a recorded decision,
not drift. Closed.

**V40 — the assumption is verified, and it is false for a named set, Session 17, 12 November
2026. The gate rework is scoped here and was not built this session.** `gates/editable.mjs`
(line ~503) counts every visible leaf element outside a `data-nostamp` region as editable on
the stated ground that "the observer auto-stamps it". The observer is `autoStampRun` in app.js,
and it stamps only elements matching `AUTO_SEL` whose own text is a contiguous run of at least
two characters. The gate's LEAF list and `AUTO_SEL` disagree: **td, dt, dd, blockquote,
.ev-name, .ev-desc, .link-item and .qz-opt are counted by the gate and never stamped by the
observer** — an unkeyed element of one of those kinds, outside `data-nostamp`, is reported
editable and cannot be edited. The branch is wrong in a second way: the gate counts after the
observer has run, so an element the observer could stamp already carries `data-edit` and is
counted by the first branch; the auto-stamp branch fires only where stamping did not happen.
**The rework, for the next session on this block:** in editable.mjs, stop counting the
auto-stamp branch as editable — judge an unkeyed element against `AUTO_SEL`'s kinds (read from
app.js's text, the parity idiom, not a second hand copy) or count it unowned — then run the
gate, adjudicate every newly unowned row (key the element, declare it owned, or exempt it with
a reason), remove the four dead addresses from the same file's ROUTES (V36's residue, above),
and recalibrate (`gates/cal_editable.mjs`) with a dated baseline. Until then the gate's
editable counts overstate coverage for the eight kinds named, and its unowned counts are a
floor, not the number.

## BLK-OPS · Backup, restore, and the things nobody can undo

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**Sweep, 5 Oct 2026 (addendum 9, Part B, Batch 5 — the partly built site-wide patterns):** Backup, restore, irreversibles · *PARTLY* · still owed: O55, O75, O76, A188-A191. The sweep's evidence: O5 built: adminSiteBackup, adminRestoreBegin/Part/Backup, adminSnapshotSite and ops/suite_backup.mjs; July-1 reset, WebP/fonts, A189-A191 not evidenced.
**Size 1–2 sessions · Lane CAREFUL · overnight: yes**

| # | What |
|---|---|
| O5 | **Backup and restore — a downloadable whole-site snapshot.** Built — `adminSiteBackup`, `adminRestoreBegin/Part/Backup`, `adminSnapshotSite`; `ops/suite_backup.mjs` passes 159/0 (Session 15's full check). This row's "There is none" was stale; corrected Session 15, 12 Nov 2026 |
| O55 | The July-1 reset has never been exercised across a real boundary **Ruled Keep, 15 November 2026 — recommendation accepted.** |
| O76 | Skills-guide PNGs to WebP, and self-host the fonts **Ruled Keep, 15 November 2026 — recommendation accepted.** |
| A189 | Nothing enforces that the `STATE` block is updated **Ruled Keep, 15 November 2026 — recommendation accepted.** |
| A190 | The admin guide and changelog still use the retired words |
| A188 | `parity_check.sh` pins `REF_SHA` — undecided, and the deadline passed **Ruled Keep, 15 November 2026 — recommendation accepted.** |

**Session 17 dispositions, 12 November 2026 — BLK-OPS remainder and Q18.** Each row verified against the tree before any build, as in Sessions 15–16.

- **O55 / A507 — stands open by the calendar.** The site went live 2 August 2026, after 1 July 2026, so no July 1 boundary has occurred in production; the first real exercise is 1 July 2027. No suite fakes the boundary under the names searched (`yearReset`, `July 1`, `annualReset` across `netlify/` and `ops/`). Nothing to build; the date is the blocker.
- **O6 — not settleable from the surviving record.** Its fuller text stood in the same lost Batch 5 working papers as BLK-FIND's O36 and BLK-EDIT's H1–H4. What survives: the 3 September 2026 review's decision list names Q1–Q4 (Q4 = the CSP enforcement date and whether a sanitiser dependency is allowed); the sanitiser half was settled by building (`netlify/lib/sanitize.mjs` serves both halves). Q7 survives nowhere the tree holds. Nothing invented; flagged for Nicholas with the rest of the Batch 5 losses.
- **O75 — answered in part.** The whole-site pass machinery is `ops/audit.mjs`, and its fingerprint cache in the main tree is dated 3 September 2026 — a full audit pass ran then. The 5 October sweep still listed the readiness pass as owed, so either it meant a distinct exercise (whose text does not survive) or it missed that run. Last evidenced full pass: 3 September 2026.
- **O76 — half built.** The fonts half was done 11 August 2026 (D2): the fonts.googleapis.com link is gone and `repo/assets/css/fonts.css` self-hosts. The skills-guide images are still PNG (`repo/assets/img/skills/` — asm.png, transparency.png, colors.png and their siblings). Conversion plus reference updates is scoped work for a session that can weigh each image's quality, not a batch conversion run blind.
- **A189 — verified open.** The STATE block is `docs/WORK.md`'s (line 34, a hand-kept "twelve lines, newest first" convention); nothing in the check compares it against the tree. RIG-7 in Priority 9 carries the proposed remedy (an `ops/` script at push time) — a workflow decision, not taken here.
- **A190 — closed on evidence.** Zero occurrences of the retired name in `docs/CHANGELOG-HANDOFF.md`, `docs/ADMIN-DASHBOARD.md` or `repo/modules/`. The only `docs/` hits are quoted source documents under `docs/sources/competencies-2026/` — sources reproduced as sources, not the guide's or the changelog's own voice.
- **A191 — not buildable from this tree.** The `@claude` GitHub App's tier is a GitHub-side installation setting in Nicholas's organisation settings; no code here changes it. It stands as an external-admin note.
- **Q18 (the dead-destination sweep, riding with this block) — measured, adjudication outstanding.** `gates/drift.mjs` on this tree: 54 findings, 17 P1 — 3 [literal] (the build-owned group, itemised at BLK-EDIT's O54), 8 [unregistered] (a URL appearing in 2 files and not in the registry; each needs a registry decision, which is a data ruling, not a build), 5 [token-drift], 1 [edit-hook]; the 37 P2 are mostly [authored] rows the gate itself sends to the author. The sweep's build-owned share is the literal group; the rest is adjudication, counted here so the next session starts from numbers.


**O5 first.** Everything else in this queue is easier to attempt when there is a way back.

---

# THE PHISHING REWRITE AND THE TRAINING SWITCHES — cut 3 September 2026

**The authority is his rewritten sheet, `_xfer/Phishing training text — rewritten.csv`** — 319 of
334 rows rewritten, dry-run 3 Sep: **231 leaves change · 0 refused · 0 unknown keys · every
correct-answer letter identical · both `{{l1}}` link tokens intact**. The companion Word guide
("Avoid Phishing — Badger Supports Training Guide") stays OFF the site — ruled 3 Sep: it is the
print copy; the training is the site's copy. The 28 Aug ruling (the 18 stale cross-references are
fixed inside the redesign) is satisfied by the sheet itself — measured: every related label and
every source note in the rewritten file names a real, current title. His four rulings of 3 Sep
are written into the items. Sheet notes 1–19 are editorial rationale, not build work, except the
two the Accept lines below carry (the acknowledgement claim and the inert links).

# PRIORITY 9 · THE RIG — BOUNDED, NEVER A SESSION OF ITS OWN

**CLAUDE.md Rule 2 governs this whole section.** The rig grew a second workstream that improved
testing instead of the website, and that is why the build felt stuck. **No new gate unless it
retires one.** Fold each of these into a session that is already building something.

| # | What | Size |
|---|---|---|
| RIG-1 | `verify_v8` dies at check 37 on the tour overlay — make it finish or retire it | small |
| RIG-2 | `gates/integrity.mjs` crashes above its own `try` — same choice | small |
| RIG-3 | Four calibrations throw and run zero cases | small |
| RIG-4 | Three calibrations pass without proving anything | small |
| RIG-5 | Five gates build a route list the rig cannot read | small |
| RIG-6 | `ux3` cannot finish | small |
| RIG-7 | Nothing updates the `STATE` line at push time — a script in `ops/` | small |
| RIG-8 | Replace hard waits with web-first assertions | one session, after RIG-1 |

**RIG-1 and RIG-2 are the honest ones to do first**, because a gate that never finishes is quoted
in reports as though it had.

---

# PRIORITY 10 · GO-LIVE

`home.badgersupports.org` is **live** — confirmed 2 August 2026 from a signed-out browser.
These are the close-out items, not the launch.

| # | What | Size |
|---|---|---|
| Q11 | Go-live readiness | 1–2 sessions |
| Q19 | Preview and live-site parity | 1 session |
| Q21 | The Netlify bill — the rate limiter's share of a warm boot, and read the live meter | one look |
| Q22 | Close out | 1–2 sessions, plus a long-suite run |
| Q30 residual | Prove Business Development director scoping on the published path | minutes |

---

# PRIORITY 11 · SECURITY — the 4 September penetration test

**Four items, all P2 or P3.** The three P1 findings from that pass are **closed and live** —
verified against the running site on 7 September: a cross-site POST answers `403`, a 2 MB body
answers `413`, and `checkLoginFlood` plus the `if (!ok) return;` housekeeping guard are in the
deployed tree. `BOOTSTRAP_SECRET` was deleted from the Netlify environment on 7 September, closing
SEC-004 from the 28 August register.

**Nicholas cleared PT-1, PT-2 and PT-4 for an overnight run on 7 September 2026.** They carry
`overnight: yes` above and need no further ruling to be picked up. **PT-3 does not go with them** —
its notice edit mints a version every member must agree to, and that timing is his.

**The report is `archive/audit-20260916/2026-09-04/pentest/PENTEST-20260904.md`; the full specification for
each item below, including the evidence and the guidance the decisions rest on, is
`archive/audit-20260916/2026-09-04/pentest/WORK-ITEMS.md`.** Nicholas ruled on all four on 4 September. Open
the specification for the item you are building; these entries are the queue's summary of it, not
a second copy of the reasoning.

---

# DOCUMENT DEFECTS — fix in the session that opens the document

These are documents that say something the code contradicts. **CLAUDE.md's standing instruction:
if a document tells you to do the wrong thing, fix it in the same session.** None of these is a
session.

| Document | What is wrong |
|---|---|
| `TRANSFER.md` | Still carries the one-suite-at-a-time rule, which `ops/check.mjs` retired |
| `TRANSFER.md` §9 | Gives the wrong done-green |
| `repo/modules/README.md` | The worked example is wrong |
| `GO-LIVE-CHECKLIST` · `ADMIN-GUIDE` | Still carry dead steps from the Apps Script era |
| Skills Guide | Forty `h1` elements on one page, and a vague fold label |

---

## FSY-LABEL · The Form Sync pane's buttons name their wait

**BUILT 16 November 2026 — branch `connect-formsync-working-label-2026-11-16`, awaiting a later pass.**
**Lane SMALL · owner: this build**

### Why
The pane's buttons disabled while their work ran but said nothing — the one pane that did not take the working label the rest of Connect gained in the feedback fixes. Its two run-box buttons could not take a label swap on the element: `fsyPaintRun` rebuilds the run box in the same tick as the click, so a swap landed on a discarded element (pass-4 assembly handoff, flagged not forced; Nicholas ruled BUILD 16 November 2026).

### Build
1. `FSY.work` names the run-box action in flight; `fsyPaintRun` paints the working word from state — Run Sync reads "Running…" (`app:formsync:running`), Apply reads "Applying…" (`app:formsync:applying`), each disabled with `aria-busy` — and the word clears when the call settles.
2. The buttons the pane does not repaint on click (Save, Show Resolved, each resolution button) swap their label on the live element through `fsyBusyLabel`, the word resolved through `edt` at the call site so it stays in the copy system — "Saving…" (`app:formsync:saving`), "Loading…" (`app:formsync:loading-resolved`) — restored on settle, success or failure.
3. The shared `whileSubmitting` component is untouched; no reason prompts; no other behaviour changed.

### Accept
- Bundle gate 196/0; form-sync suite 10/10; form-wording suite 70/0.
- Seeded-rig proof (each answer held 3 s at the network layer): all five buttons read their working word mid-flight, disabled, and restored after — 20/20 checks, no page errors. Screenshots `connect-formsync-working-label-{preview,apply,save,resolved,resolve}-2026-11-16.png` in `~/workspace/shots/`.
- Copy: the admintext key diff is exactly the four new keys added, none removed; the copy index stands at 10,057 entries.

### Files
`repo/assets/js/app.js` (the FSY pane only) · derived: `repo/assets/js/copy-index.js`, `repo/assets/js/copy-text.js`, `netlify/lib/builtin-copy.mjs`, `netlify/lib/builtin-admintext.mjs`, `MAP.md`

### Watch
Joins a later Connect pass (pass 4 was already assembled when this was ruled). The assembly joins this branch with pass 4's tree, which carries the labelled `whileSubmitting`; the two do not conflict — this pane paints from its own state and never calls the shared guard.

**Closed 22 November 2026:** branch merged at `7929cc01`, shipped in Connect pass 5 (merge `c2eb1043` at main, pushed; pass 5 verified live 21 November 2026).
## UX-BACK-TO-TOP · Version History ends with a way back to the top

**BUILT 16 November 2026 — branch `connect-ux-back-to-top-2026-11-16`, awaiting a later pass.**
**Lane SMALL · owner: this build**

### Why
Version History (`#/module/changelog`) is the longest page on the site — 13,701px on the
seeded rig, fourteen version sections in one column — and nothing on it returned a reader
to its top but scrolling (UX placement audit, Finding 4; Nicholas ruled BUILD
16 November 2026). The page's former jump list is a separate, already-ruled matter and is
not restored by this item.

### Build
1. `renderChangelog` (app.js) appends one plain text link after the last release section,
   where the page's own content ends: "Back to top" (`app:changelog:back-to-top`, keyed like
   the page's other `app:changelog:` strings), in the ordinary link dress — no new CSS, no
   floating button, no contents list.
2. The href is the bare fragment `#view`, the skip link's own target: `bareFragmentJumps()`
   intercepts bare fragments, scrolls through `scrollToEl()` and moves focus to the view,
   so the link never reaches the hash router.

### Accept
- Bundle gate 196/0; the changelog suite (`ops/p6_changelog.mjs`) 14/0.
- Seeded-rig proof 15/0: exactly one such link, after the last section with nothing of the
  page's own content after it; Tab reaches it and Enter returns the view to the top with
  focus on the view and the address still `#/module/changelog`; a click does the same; no
  page errors. Screenshots `connect-ux-back-to-top-{foot,top,after-enter}-2026-11-16.png`
  in `~/workspace/shots/`.

### Files
`repo/assets/js/app.js` (renderChangelog only) · derived: `repo/assets/js/copy-index.js`,
`repo/assets/js/copy-text.js`, `netlify/lib/builtin-copy.mjs`, `MAP.md`

### Watch
Joins a later Connect pass. The one new copy key will move the merge-time coverage line,
as every new key does.

**Closed 22 November 2026:** branch merged at `7cdce37d`, shipped in Connect pass 5 (merge `c2eb1043` at main, pushed; pass 5 verified live 21 November 2026).
## UX-ANN-TYPE-SEG · The Announcements type filter is a segmented control

**BUILT 16 November 2026 — branch `connect-ux-announce-type-2026-11-16`, awaiting a later pass.**
**Lane SMALL · owner: this build**

### Why
On Admin › Announcements the type filter was a 4-option select (All Types / Post /
Page banner / Pop-up) — below the range where a dropdown earns its two clicks, where the
site's own pattern is a visible choice (UX placement audit, Finding 6; Nicholas ruled
BUILD, the recommended form, 16 November 2026). The same finding's other half is a
scope limit: the Admin › People role filter (5 options) stays a select, untouched.

### Build
1. `adminAnnounce` (app.js) draws the filter as Events' List/Month segment — `.ev-seg`,
   a radiogroup of four radio buttons — in the string form Links' Board/List takes in
   the same file, with `components.radioKeys()` giving the group its keys (one Tab
   stop; arrows, Home and End choose). Not `components.seg()`: that component refuses
   a fourth option by design.
2. The values are the select's own — `""` for All Types, then `annTypes()` — the
   default stays All Types, a click sets `state.type` and calls `anaDraw()`, so the
   filtering is identical. The words are the select's own, under their existing keys
   (`app:ana:all-types`, and `annTypes()` gains the key each label already uses, so the
   buttons carry them through `edb`); the group is named by the select's own
   `app:paintAnns:type` key. No new copy keys.
3. The orphaned `.ann-filters .adm-pair` rule is removed from intranet.css — the bar's
   only pair was the select's label.

### Accept
- Bundle gate 196/0; newsletters suite 84/0; webadmin suite 33/0 (fresh rig).
- Seeded-rig proof 30/0: all four segments show at once in the select's order, All
  Types checked by default; one announcement of each type posted through the pane's
  own compose dialog, and each segment then filters the list to exactly its row with
  the count moving with it; the find box still combines with the segment; arrow keys,
  Home and End choose and focus follows; the People role filter is still a select
  with its five options; no page errors. Screenshots
  `connect-ux-announce-type-{bar,post,banner,popup,people}-2026-11-16.png` in
  `~/workspace/shots/`.

### Files
`repo/assets/js/app.js` (adminAnnounce + annTypes) · `repo/assets/css/intranet.css`
(one rule removed) · derived: `repo/assets/js/copy-index.js`,
`netlify/lib/builtin-copy.mjs`, `MAP.md`

### Watch
Joins a later Connect pass. No new copy keys, so the merge-time coverage line does
not move for this item.

**Closed 22 November 2026:** branch merged at `82013c1f`, shipped in Connect pass 5 (merge `c2eb1043` at main, pushed; pass 5 verified live 21 November 2026).
## UX-FINDER-ARROWS · The Resource Finder rail's arrows are named and in the tab order

**BUILT 16 November 2026 — branch `connect-ux-finder-arrows-2026-11-16`, awaiting a later pass.**
**Lane SMALL · owner: this build**

### Why
The "Browse by Topic" rail on Resources paged with two arrow buttons built
`tabindex="-1" aria-hidden="true"` — clickable by mouse, invisible to keyboard and
assistive technology (UX placement audit, Finding 7; Nicholas ruled BUILD, the
recommended form, 16 November 2026). No function was lost — the rail itself scrolls —
but an interactive element hidden from AT is a consistency defect (WCAG 2.2 §4.1.2),
and the same rail pattern in the module sub-nav uses ordinary named buttons. This
reverses A11Y-004 (3 September 2026), which had kept the arrows hidden; the reversal
is recorded in the comment above `findRailHTML`.

### Build
1. `findRailHTML` (app.js): the two arrows lose `tabindex="-1"` and `aria-hidden="true"`
   and gain an `aria-label` through the copy system, mirroring the sub-nav's arrows
   (`ui:create:scroll-sections-left` / `-right`, "Scroll Sections Left" / "Scroll
   Sections Right", in `ui/shell.js`): new keys `find:scroll-topics-left` ("Scroll
   Topics Left") and `find:scroll-topics-right` ("Scroll Topics Right"), resolved with
   `esc(edt(...))` exactly as the rail group's own label in the same function.
2. Nothing else about the rail changes: same buttons, same click handler, same 80%
   paging, same end-state disabling, same removal when nothing overflows, same chips.
   The rail's `#find-rail-note` count description stays. Comments updated in app.js
   (the A11Y-004 block and the click handler's note) and in intranet.css (the
   rail-arrows comment) — no CSS rule changed; the global `:focus-visible` ring
   already covers the buttons.

### Accept
- Bundle gate 196/0; suite_search 49/0 (8 still-failing targets are its recorded
  expected-fail targets).
- Seeded-rig proof 18/0: neither arrow carries `aria-hidden` or `tabindex`; the
  accessibility tree names both buttons; Tab from the top of the page reaches the
  right arrow (22 stops) and, with the rail paged, the left arrow; one Enter on the
  right arrow pages the rail 728px (80% of its width); Enter on the left arrow
  pages it back; mouse clicks page both ways; the 16 chips are byte-identical
  before and after and still toggle; no page errors. Screenshots
  `connect-ux-finder-arrows-{rail-rest,right-arrow-focused,left-arrow-focused,after-keyboard}-2026-11-16.png`
  in `~/workspace/shots/`.

### Files
`repo/assets/js/app.js` (findRailHTML, its comments, the click handler's comment) ·
`repo/assets/css/intranet.css` (comment only) · derived: `repo/assets/js/copy-index.js`,
`repo/assets/js/copy-text.js`, `netlify/lib/builtin-copy.mjs`, `MAP.md`

### Watch
Joins a later Connect pass. The two new copy keys will move the merge-time coverage
line, as every new key does.

**Closed 22 November 2026:** branch merged at `3b9db312`, shipped in Connect pass 5 (merge `c2eb1043` at main, pushed; pass 5 verified live 21 November 2026).

---

# RETIRED — with the reason

**Nothing below is work. It is here so a future session does not resurrect it.**

**Pointer-only retirement — his ruling of 11 November 2026, applied in Session 13.** Held build specs in this file convert to one-line pointers naming where their full text lives; the full text is never deleted, only held in the archive copies each section names. The first conversion under this ruling is the baseline criteria block in this section.

## QOL-HERO-FOLD · Home's welcome hero folds once the walkthrough is done

### Why
Home opened with the full welcome banner (photo band, greeting card, title,
tagline, People and Links buttons) on every visit, so the Announcements and
Coming Up cards a returning member came for started below the fold all year.
Nicholas ruled BUILD on 16 November 2026, on the quality-of-life audit
(`~/workspace/QOL-AUDIT-2026-11-16-CONNECT.md`, item 6): once a member has
taken the walkthrough, the hero folds to the greeting line.

### Build
Built on branch `connect-qol-hero-fold-2026-11-16` (off main `1142bee`), plus
the regenerated MAP.md:

1. `renderHome()` in `repo/assets/js/app.js`: the greeting line is factored
   into one `greetLine` (the banner's own `home:hero:greetline` template over
   `home:hero:kicker`, unchanged), and the banner is chosen by the existing
   `walkDone()` — the same fact the walk itself and My Account's walkthrough
   card read. Done: a slim `.home-greet` div carrying the greeting line alone.
   Not done: the full `.home-welcome` banner, byte-for-byte as before.
2. `repo/assets/css/intranet.css`: `.home-greet` rules beside the `.overcard`
   block — the kicker in the overcard's colour, centred the same way, the
   standard gap under it. No other page's styles touched.
3. No copy added, removed or reworded; no new state kept. The hero title,
   text and buttons still paint for every member who has not ended the walk,
   and their copy stays editable through the admin text tools.

### Accept
- Bundle gate 196/0; suite_myaccount 24/0; suite_notice 29/0;
  suite_safety 526/0 — all on the branch tree.
- Seeded-rig walk (demo director, 1440×1000), first-run path completed
  (notice agreed, own password chosen): walkthrough not ended — the full
  banner paints ("Welcome to Badger Supports Connect"), Announcements top at
  y=784; walkthrough ended — no `.home-welcome`, the greeting line alone
  ("Good Evening, Demo."), Announcements and Coming Up both fully inside the
  first screenful (y 401–695). Zero page errors in either state.
- Screenshots: `~/workspace/shots/connect-qol-hero-fold-full-2026-11-16.png`,
  `~/workspace/shots/connect-qol-hero-fold-folded-2026-11-16.png`.
- Handoff: `~/workspace/CONNECT-QOL-HERO-FOLD-HANDOFF-2026-11-16.md`.
  Not merged, not pushed — joins the next Connect pass.

### Files
`repo/assets/js/app.js` — `renderHome()`; `repo/assets/css/intranet.css` —
`.home-greet`; `MAP.md` — regenerated; `QUEUE.md` — this entry.

**Closed 22 November 2026:** branch merged at `23650594`, shipped in Connect pass 5 (merge `c2eb1043` at main, pushed; pass 5 verified live 21 November 2026). Closing this item does not close HOME-BANNER-RESTORE below, which reversed the fold and shipped in pass 6.


**Struck from the open list 4 December 2026** — Connect publish-set assembly housekeeping: the nightly stale-queue check verified this item closed and live; the entry moves to the completed record below, unchanged but for this note.
---

## Completed and archived 10 November 2026 — Session 10 queue cleanup

Each item below was verified complete from evidence (its build commit is an ancestor of a published commit, or it was closed by his decision), then moved here out of the open queue. The full text of every item is in git history at e4dbe22, and in `Admin/_archive/QUEUE-before-cleanup-2026-11-10.md` in the working folder (outside this repo — the pre-commit guard refuses a full queue copy inside it).

| Item | Evidence |
|---|---|
| GOOGLE-SIGNIN | Live 30 Oct 2026 — published 202b88f, migration 036, Google switched on by Nicholas the same day. |
| MAIL-NETID | Built 9216789 (30 Oct 2026); published in dbca5ea, 7 Nov 2026. |
| MAIL-GOOGLE-READY | Built 0e9afcd (30 Oct 2026); published in dbca5ea, 7 Nov 2026. |
| MAIL-BULK-REMOVE | Built bad0dba (30 Oct 2026) inside MAIL-ADMIN-REDESIGN; published in dbca5ea, 7 Nov 2026. |
| MAIL-ADMIN-REDESIGN | Built bad0dba (30 Oct 2026); published in dbca5ea, 7 Nov 2026. What it left is MAIL-REDESIGN-AFTER, still open. |
| STATUS-CAN-SAY-DOWN | Built e348aa6; published b9d7ebd, 2 Nov 2026, and read live that night. |
| TRAINING-CSV-NO-SUSPENDED | Built e86aea0 (2 Nov 2026); published in dbca5ea, 7 Nov 2026. |
| RATESTATUS-PER-PERSON | Built e86aea0 (2 Nov 2026); published in dbca5ea, 7 Nov 2026. |
| EVENTSETUP-LAZY-READS | Built e86aea0 (2 Nov 2026); published in dbca5ea, 7 Nov 2026. |
| SPILL-DESK-ID-SHAPE | Built e86aea0 (2 Nov 2026); published in dbca5ea, 7 Nov 2026. |
| AUDIT-11 | Built 23e2178 (2 Nov 2026), Accept proved in a browser; published in dbca5ea, 7 Nov 2026. |
| AUDIT-12 | Built 23e2178 (2 Nov 2026), Accept in suite_volunteer; published in dbca5ea, 7 Nov 2026. |
| AUDIT-13 | Built 77e2302 (2 Nov 2026), Accept proved in a browser (12 of 12); published in dbca5ea, 7 Nov 2026. |
| AUDIT-14 | Built 23e2178 (2 Nov 2026), Accept in suite_safety; published in dbca5ea, 7 Nov 2026. |
| AUDIT-15 | Built 3c50422 (2 Nov 2026) after his 30 Oct decision, Accept proved in suites and a browser (18 of 18); published in dbca5ea, 7 Nov 2026. |
| AUDIT-16 | Built 23e2178 (2 Nov 2026), all three Accept commands pass; published in dbca5ea, 7 Nov 2026. |
| WORDING-BLOCK-ONE-LINE | Built ebe9b70 (6 Nov 2026); published in dbca5ea, 7 Nov 2026. |
| PUBLIC-COPY-SETTING-NAMES | Closed 2 Nov 2026 — his decision: leave the names for now. Nothing to build. |
| CONNECT-AUTHENTICATING | Built in the 3 Nov candidate (e609ac6); published 9b131d7, 3 Nov 2026, read-only live checks passed. |
| RESOURCES-REPORT-FLAG | Quiet flag-and-label built in the 3 Nov candidate; published 9b131d7, 3 Nov 2026. Report alerts are CONNECT-NOTIFICATION-SETTINGS, still open. |

## Completed and archived 11 November 2026 — queue reduction

Each item below was verified complete, superseded, or closed by his decision from the evidence named, then moved here out of the open queue. The full text of every item is in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md` in the working folder (outside this repo — the pre-commit guard refuses a full queue copy inside it) and in git history at `48bcc07`, the commit before this reduction began. Items from the 2026-08-14 integrity baseline kept their acceptance criteria verbatim in the block after this table until his pointer-only ruling of 11 November 2026 converted that block to pointers (Session 13); the criteria live in the archive copy named above, and `tools/queue_integrity.py --strict` passes against its re-struck baseline.

| Item | Evidence |
|---|---|
| CONF-1 | Closed 7 Oct 2026 — his answer “Show them in the event's details pop-up next”: an event's Responsibilities show in its Details pop-up (78804b2, published). Mock-up remainder superseded 6 Oct 2026 (AM13). |
| CONF-2 | Closed 6 Oct 2026 (AM13) — his ruling closed every row whose only remaining work was matching the mock-up; the section head names CONF-1, CONF-21, CONF-27 and EV-10/11/13/14 as the only rows keeping an open part, and this row is not among them. |
| CONF-3 | Closed 6 Oct 2026 (AM13) — his ruling closed every row whose only remaining work was matching the mock-up; the section head names CONF-1, CONF-21, CONF-27 and EV-10/11/13/14 as the only rows keeping an open part, and this row is not among them. |
| CONF-4 | Superseded 5 Oct 2026 — his 20 Aug and 15 Sept rulings on the highlight badge (fe92b5e, published); closed by the sweep (Addendum 9 Part F), confirmed in the shipped CSS. |
| CONF-5 | Closed 6 Oct 2026 (AM13) — his ruling closed every row whose only remaining work was matching the mock-up; the section head names CONF-1, CONF-21, CONF-27 and EV-10/11/13/14 as the only rows keeping an open part, and this row is not among them. |
| CONF-6 | Closed 6 Oct 2026 (AM13) — his ruling closed every row whose only remaining work was matching the mock-up; the section head names CONF-1, CONF-21, CONF-27 and EV-10/11/13/14 as the only rows keeping an open part, and this row is not among them. |
| CONF-7 | Superseded 6 Oct 2026 (AM13) — his words: “The events layout is fine, supercede and close other queued items.” Its only remaining work was matching the 11 August mock-up. |
| CONF-8 | Closed 6 Oct 2026 (AM13) — his ruling closed every row whose only remaining work was matching the mock-up; the section head names CONF-1, CONF-21, CONF-27 and EV-10/11/13/14 as the only rows keeping an open part, and this row is not among them. |
| CONF-9 | Closed 6 Oct 2026 (AM13) — his ruling closed every row whose only remaining work was matching the mock-up; the section head names CONF-1, CONF-21, CONF-27 and EV-10/11/13/14 as the only rows keeping an open part, and this row is not among them. |
| CONF-10 | Closed 6 Oct 2026 (AM13) — his ruling closed every row whose only remaining work was matching the mock-up; the section head names CONF-1, CONF-21, CONF-27 and EV-10/11/13/14 as the only rows keeping an open part, and this row is not among them. |
| CONF-11 | Closed 6 Oct 2026 (AM13) — his ruling closed every row whose only remaining work was matching the mock-up; the section head names CONF-1, CONF-21, CONF-27 and EV-10/11/13/14 as the only rows keeping an open part, and this row is not among them. |
| CONF-12 | Closed 6 Oct 2026 (AM13) — his ruling closed every row whose only remaining work was matching the mock-up; the section head names CONF-1, CONF-21, CONF-27 and EV-10/11/13/14 as the only rows keeping an open part, and this row is not among them. |
| CONF-13 | Closed 6 Oct 2026 (AM13) — his ruling closed every row whose only remaining work was matching the mock-up; the section head names CONF-1, CONF-21, CONF-27 and EV-10/11/13/14 as the only rows keeping an open part, and this row is not among them. |
| CONF-14 | Superseded 6 Oct 2026 (AM13) — his words: “The events layout is fine, supercede and close other queued items.” Its only remaining work was matching the 11 August mock-up. |
| CONF-15 | Superseded 5 Oct 2026 — his 16 Sept ruling: the rail card is one button opening Details (d34cdb5, published); closed by the sweep (Addendum 9 Part F). |
| CONF-16 | Closed 6 Oct 2026 (AM13) — his ruling closed every row whose only remaining work was matching the mock-up; the section head names CONF-1, CONF-21, CONF-27 and EV-10/11/13/14 as the only rows keeping an open part, and this row is not among them. |
| CONF-17 | Superseded 6 Oct 2026 (AM13) — his words: “The events layout is fine, supercede and close other queued items.” Its only remaining work was matching the 11 August mock-up. |
| CONF-18 | Superseded 6 Oct 2026 (AM13) — his words: “The events layout is fine, supercede and close other queued items.” Its only remaining work was matching the 11 August mock-up. |
| CONF-19 | Superseded 6 Oct 2026 (AM13) — his words: “The events layout is fine, supercede and close other queued items.” Its only remaining work was matching the 11 August mock-up. |
| CONF-20 | Superseded 6 Oct 2026 (AM13) — his words: “The events layout is fine, supercede and close other queued items.” Its only remaining work was matching the 11 August mock-up. |
| CONF-21 | Closed 7 Oct 2026 — his answer “Announce it”: new-tab links announce themselves (57108e9, 78804b2, published). Mock-up remainder superseded 6 Oct 2026 (AM13). |
| CONF-22 | Superseded 6 Oct 2026 (AM13) — his words: “The events layout is fine, supercede and close other queued items.” Its only remaining work was matching the 11 August mock-up. |
| CONF-23 | Superseded 6 Oct 2026 (AM13) — his words: “The events layout is fine, supercede and close other queued items.” Its only remaining work was matching the 11 August mock-up. |
| CONF-24 | Superseded 5 Oct 2026 — his 13 Sept ruling cut the intro sentence; closed by the sweep (Addendum 9 Part F), confirmed in events.js. |
| CONF-25 | Superseded 5 Oct 2026 — the shared banded page head on every page (fe92b5e, published); closed by the sweep (Addendum 9 Part F). |
| CONF-26 | Closed 6 Oct 2026 (AM13) — his ruling closed every row whose only remaining work was matching the mock-up; the section head names CONF-1, CONF-21, CONF-27 and EV-10/11/13/14 as the only rows keeping an open part, and this row is not among them. |
| CONF-27 | Closed 16 Oct 2026 — his ruling “Title Case there too”; built and published in 415b0fc. |
| CONF-28 | Closed 6 Oct 2026 (AM13) — his ruling closed every row whose only remaining work was matching the mock-up; the section head names CONF-1, CONF-21, CONF-27 and EV-10/11/13/14 as the only rows keeping an open part, and this row is not among them. |
| CONF-29 | Superseded 6 Oct 2026 (AM13) — his words: “The events layout is fine, supercede and close other queued items.” Its only remaining work was matching the 11 August mock-up. |
| CONF-30 | Superseded 6 Oct 2026 (AM13) — his words: “The events layout is fine, supercede and close other queued items.” Its only remaining work was matching the 11 August mock-up. |
| EV-10 | Closed 7 Oct 2026 (Batch 10) — both owed parts built, both halves; published in 06b3bce. |
| EV-11 | Closed 7 Oct 2026 (Batch 13) — paste rows with a reason on every skipped row, both halves; published in e8c0daf (“EV-11 closed”). |
| EV-12 | Superseded 5 Oct 2026 — it became WM-1 in Priority 2 (closed by the sweep, Addendum 9 Part F). |
| EV-13 | Built 8 Oct 2026 (Batch 24) and published in 702168c; the one open Accept line (colour by area) closed by his ruling of 16 Oct 2026: “No, types and roles only.” |
| EV-14 | Closed 7 Oct 2026 (Batch 12) — saved rooms, both halves, and with them every extra on the row; published in 02e808c, 854934c and 06b3bce. |
| WIZ-1 | Complete 5 Oct 2026 — verified by the sweep and confirmed in code (events.js, `openWizard`). |
| WIZ-2 | Complete 5 Oct 2026 — verified by the sweep and confirmed in code (app.js, `soyOpenWizard`). |
| ADM-COPY | Superseded 5 Oct 2026 — the admin port to cards (2ae7ddd, published); an inventory, not work (closed by the sweep, Addendum 9 Part F). |
| DEF-1 | Complete 5 Oct 2026 — verified by the sweep and confirmed in code (api.mjs, `assertTiers`). |
| DEF-7 | Complete 5 Oct 2026 — verified by the sweep and confirmed in code (app.js, `afterSignInPaint`). |
| DEF-11 | Complete 5 Oct 2026 — verified by the sweep and confirmed in code (.githooks/pre-commit, `precommit_check`). |
| DEF-15 | Closed 6 Oct 2026 — not reproducible on the current tree; the three documents read clean through `adminNoticeVersion` on a fresh local server. |
| DEF-10 | Complete 6 Oct 2026 (Batch 51) — the two divergences are recorded as deliberate in docs/CHECKS.md. |
| DEF-12 | Complete 5 Oct 2026 — verified by the sweep and confirmed in code (app.js, `soon`). **Amended 11 Nov 2026: CON-10's removal (his ruling of that day) retired the three tiles this item made reachable, so the ruling has no live subject left in the registry; the `soon` guard itself stays in code for any future `soon` module.** |
| DEF-14 | Superseded 6 Oct 2026 — the 14 Aug 2026 ruling removed the flecks this item describes. |
| DEF-16 | Complete 5 Oct 2026 (Batch 38, re-verified first) — `ovimg` joins SITE_STORES; published in the security batch 4c636d0. |
| CMP-1 | Closed 16 Oct 2026 — his ruling: “Not needed on Connect.” Connect is members-only, not a public site. |
| CMP-2 | Complete 5 Oct 2026 — verified by the sweep and confirmed in compliance.json (`Wage Exemption Form`). |
| CMP-3 | Complete 5 Oct 2026 — verified by the sweep and confirmed in legal.json (`21. Terms Contact`). |
| CMP-4 | Complete 5 Oct 2026 — verified by the sweep and confirmed in legal.json (`Request Assistance or Report a Barrier`). |
| CMP-5 | Closed 16 Oct 2026 — his ruling “Lower it to 2.1 AA”; built the same day (the statement names WCAG 2.1 AA in its three places) and published in 1477bfa. |
| CMP-6 | Built 16 Oct 2026 under his ruling “Un-hold: re-import it” and published in 19f13d0. |
| CMP-7 | Closed 16 Oct 2026 — his ruling: “Close it.” (DEF-6, the mechanism it pointed at, stays open in Priority 5.) |
| SITE-2 | Built 16 Oct 2026 under his ruling “Strike all unapproved ones” and published in e0b2540 (“Eleven helper sentences he never approved are gone”). |
| Q37 | Closed 16 Oct 2026 — his ruling: “Drop it; Home is fine.” Closed with Q39. |
| Q38 | Complete 5 Oct 2026 — verified by the sweep and confirmed in code (app.js, `metaKey`). |
| Q39 | Closed 16 Oct 2026 — his ruling closed it with Q37. |
| Q40 | Superseded 5 Oct 2026 — built as the Org Chart, ORG-1 to ORG-8 (5856391, published); closed by the sweep (Addendum 9 Part F). |
| Q20 | Built 16 Oct 2026 under his ruling “Minify it” and published in 56825f3. |
| BLK-NOTIF | Closed 16 Oct 2026 — his ruling “Drop it for now”; his decisions of 24 Oct 2026 keep it closed (PLAT-C3 and XSEC-4 cover reminders). |
| BLK-DBGIT | Complete 5 Oct 2026 — verified by the sweep and confirmed by commit 35738b5 (published). |
| OWED-13 | Complete 5 Oct 2026 — verified by the sweep and confirmed in tools/queue_integrity.py (`--calibrate`). |
| PH-1 | Complete 5 Oct 2026 — verified by the sweep and confirmed in registry.json (`Avoid Phishing`). |
| PH-2 | Complete 5 Oct 2026 — verified by the sweep and confirmed in code (content.mjs, `adminSetModuleVisibility`). |
| PH-3 | Complete 5 Oct 2026 — verified by the sweep and confirmed by commit 4b25af8 (published). |
| PT-1 | Complete 5 Oct 2026 (Batch 38, re-verified first) and published in 4c636d0; his prompt of 24 Oct 2026 records “This item stays complete.” |
| PT-2 | Complete 5 Oct 2026 (Batch 38, re-verified first) and published in 4c636d0. (The count-only live read he asked for is AM12-11's own row.) |
| PT-3 | Built 16 Oct 2026 under his ruling “Reword to match” and published in 1477bfa. |
| PT-4 | Complete 5 Oct 2026 (Batch 38, re-verified first) and published in 4c636d0. |
| AD-1 | Complete 5 Oct 2026 — verified by the sweep (gates/press.mjs exists). |
| AD-2 | Complete 5 Oct 2026 — verified by the sweep (repo/assets/js/motion.js exists). |
| AD-3 | Complete 5 Oct 2026 — verified by the sweep (gates/popup.mjs exists). |
| AD-4 | Complete 5 Oct 2026 — verified by the sweep and confirmed in tokens.css (`--lh-snug`). |
| AD-5 | Complete 5 Oct 2026 — verified by the sweep and confirmed in base.css (`prefers-reduced-transparency`). |
| AD-6 | Complete 5 Oct 2026 — verified by the sweep and confirmed in tokens.css (`--glass-bar`). |
| AD-7 | Complete 5 Oct 2026 — verified by the sweep and confirmed in components.css (`.msg-info`). |
| SK3OCT-1 | Complete 6 Oct 2026 (Batch 49) — the 3 Oct skill-review rulings carried into CLAUDE.md rule 5 and the season tools. |
| SK3OCT-2 | Complete 4 Oct 2026, with AD4OCT-2 — every word on the Events page editable by key (aa4ecb3, published). |
| SK3OCT-3 | Complete 6 Oct 2026 (Batch 49) — the heading rule deleted, as the item allows. |
| NL3OCT-1 | Complete 6 Oct 2026 (Batch 49) — one rule, both halves (`paneSettings()` and its Mock twin). |
| NL3OCT-4 | Shipped 6 Oct 2026 — his answer “CONFIRMED as written” (Amendment 12): v1.1.0 stands first in changelog.json, one clause corrected against the live switches. |
| WTB-18 | Built and published in 4091f31 — the red launch disc and nav icons are back, and a mid-week invitation goes only to members who have not played. |
| WTB-19 | Built and published in 4091f31 — SPILL role is a list in both halves (upload, desk gate, training, People, grading). |
| WTB-20 | Built and published in 4091f31 — the first-play tutorial. |
| WTB-21 | Built and published in 4091f31 — coins by difficulty and variety, with new-face, fixed-miss, sabotage and round bonuses (migration 021). |
| WTB-22 | Built and published in 4091f31 — shop prices with base, floor, ceiling and a quote held 15 minutes (economy.mjs and its Mock twin), with the four example players. |
| WTB-23 | Built and published in 4091f31 — question variety. |
| WTB-24 | Built and published in 4091f31 — abbreviated-name challenges. |
| WTB-25 | Built and published in 4091f31 — Find Everyone needs three right answers. |
| WTB-26 | Built and published in 4091f31 — progress protected: Keep Playing / Save & Exit and resume. |
| WTB-27 | Built and published in 4091f31 — the reward pop-up equals the credit. |
| WTB-28 | Built and published in 4091f31 — the Ways to Earn guide. |
| WTB-29 | Built and published in 4091f31 — the help section in his words. |
| WTB-30 | Built and published in 4091f31 (his Priority 1) — Weekly Leaders ranks quiz points this Chicago week or today; “Most Recognized by Other Members” is gone. The notice's repo copy shipped with it; adoption on live was his step. |
| WTB-31 | Built and published in 4091f31 (his Priority 2) — rings in seven styles, worn from Settings; Admin › Recognition renames the Name Ace title everywhere. |
| WTB-32 | Built and published in 4091f31 (his Priority 3) — one short instruction under each question. |
| AD4OCT-1 | Complete 4 Oct 2026 — Edit joins the pop-up's header row before its close button; the save bar is the pop-up's first row (status table in his 4 Oct brief). Extended by AM4-2. |
| AD4OCT-2 | Complete 4 Oct 2026 — every member-facing literal in events.js and ui/*.js keyed; published in aa4ecb3. Extended by AM4-1. |
| AD4OCT-2b | Complete 4 Oct 2026, through AM4-1 — the Skills Guide's own words joined its UI map; published in 67d3645. |
| AD4OCT-3 | Complete 4 Oct 2026 — “+N more” opens the day's pop-up; month, filters and scroll kept (status table in his 4 Oct brief). |
| AD4OCT-4 | Complete 4 Oct 2026 — Today is the Chicago date, labelled and tinted; earlier days behind “Show Past Events” (status table). |
| AD4OCT-5 | Complete 4 Oct 2026 — the PSG lead reads from the Wellness & Support assignment through the one resolver; missing or ambiguous shows a message, never a guess (status table). |
| AD4OCT-6 | Complete 4 Oct 2026 — Owning Area and Colour separated on every control (4b384c3, published). The per-event Colour reopening was withdrawn by his later ruling of 4 Oct: “Events and weekly meetings have no colour of their own.” |
| AD4OCT-7 | Complete 4 Oct 2026 — admin layouts as one system of shared classes, applied across all 37 admin addresses; published in 5fd58c5. |
| AD4OCT-8 | Complete 4 Oct 2026 — Tidy the Roster is a fold on Import Roster; #/admin/tidy redirects there (status table). |
| AD4OCT-9 | Complete 4 Oct 2026 — Change History reads in plain words, and every admin save captures the value before (7b44d7e, published). |
| AD4OCT-10 | Complete 4 Oct 2026 — “Allow navigation while editing”, off by default, remembered per browser (status table). Extended by AM4-2. |
| AD4OCT-11 | Complete 4 Oct 2026 — the simpler edit toolbar: status, Save, Done and the lock up front, the rest in menus (status table). Extended by AM4-2. |
| AD4OCT-12 | Complete 4 Oct 2026 — Recognition is a primary admin destination with five focused sections (status table). |
| AD4OCT-13 | Complete 4 Oct 2026 — sliders with exact boxes for the five percentages in Points & Economy (status table). |
| BC-07 | Built and published in 5044079 (BC-07) — boosts and a gifted Helping Paw work in Compass, the shop says which game each item works in, seven Compass badges, challenges winnable by Compass points; the modes in 981a3ee. |
| BC-08 | Built and published in aaa9d84 — Recognition › Badger Compass: review, approval, settings and group counts for super admins (BC-08). |
| BC-10 | Built and published in bfa4357 — Badger Compass integrated from staging 8c1c0a0, dark until switched on (BC-10). |
| BC-11 | Released — Compass is live: its switches read true on 4 Oct 2026 (resourceQuiz, resourceBoard, checked that night for NL3OCT-4), and the Compass builds are published (bfa4357, 5044079, 981a3ee, 74e291f). |
| CAT-1 | Built and published in e3e826b — the catalog rebuilds exactly from the generator's inputs. |
| BC-13 | Built and published in e3e826b — a draft question or two for 170 more resources, from the catalog's own fields; Compass stayed dark until switched on. |
| MR-1 | Built and published in 762fb83 — a person can hold several SPILL roles, on every editor and every door (MR-1 to MR-5). |
| MR-2 | Built and published in 762fb83 — a person can hold several SPILL roles, on every editor and every door (MR-1 to MR-5). |
| MR-3 | Built and published in 762fb83 — a person can hold several SPILL roles, on every editor and every door (MR-1 to MR-5). |
| MR-4 | Built and published in 762fb83 — a person can hold several SPILL roles, on every editor and every door (MR-1 to MR-5). |
| MR-5 | Built and published in 762fb83 — a person can hold several SPILL roles, on every editor and every door (MR-1 to MR-5). |
| CH-1 | Built and published in 2c79153 — Change History: Important, All Changes and a Dashboard over one log (CH-1 to CH-7). |
| CH-2 | Built and published in 2c79153 — Change History: Important, All Changes and a Dashboard over one log (CH-1 to CH-7). |
| CH-3 | Built and published in 2c79153 — Change History: Important, All Changes and a Dashboard over one log (CH-1 to CH-7). |
| CH-4 | Built and published in 2c79153 — Change History: Important, All Changes and a Dashboard over one log (CH-1 to CH-7). |
| CH-5 | Built and published in 2c79153 — Change History: Important, All Changes and a Dashboard over one log (CH-1 to CH-7). |
| CH-6 | Built and published in 2c79153 — Change History: Important, All Changes and a Dashboard over one log (CH-1 to CH-7). |
| LB-1 | Built and published in ee74079 — the leaderboard pop-up: a trophy beside Search, three boards, four periods (LB-1 to LB-4). |
| LB-2 | Built and published in ee74079 — the leaderboard pop-up: a trophy beside Search, three boards, four periods (LB-1 to LB-4). |
| LB-3 | Built and published in ee74079 — the leaderboard pop-up: a trophy beside Search, three boards, four periods (LB-1 to LB-4). |
| LB-4 | Built and published in ee74079 — the leaderboard pop-up: a trophy beside Search, three boards, four periods (LB-1 to LB-4). |
| WTB-33 | Done 5 Oct 2026 (BATCH-41) and published in 4fca4f1 — the mode joins Choose a Mode with its own switch; suite_peoplequiz 291/0. |
| WTB-34 | Done 5 Oct 2026 (BATCH-41) and published in 4fca4f1 — the mode joins Choose a Mode with its own switch; suite_peoplequiz 291/0. |
| WTB-35 | Done 5 Oct 2026 (BATCH-41) and published in 4fca4f1 — the mode joins Choose a Mode with its own switch; suite_peoplequiz 291/0. |
| WTB-36 | Done 5 Oct 2026 (BATCH-41) and published in 4fca4f1 — the mode joins Choose a Mode with its own switch; suite_peoplequiz 291/0. |
| FTB-1 | Done 5 Oct 2026 (BATCH-42) and published in f57c9af — 40 reviewed-as-drafts building records from the university's own directory; suite_compass 264/0. |
| FTB-2 | Done 5 Oct 2026 (BATCH-42) and published in f57c9af — 40 reviewed-as-drafts building records from the university's own directory; suite_compass 264/0. |
| FTB-3 | Done 5 Oct 2026 (BATCH-42) and published in f57c9af — 40 reviewed-as-drafts building records from the university's own directory; suite_compass 264/0. |
| LH-2 | Built and published in ca0c151 — the published scripts are minified with source maps (that commit covers LH-2, LH-3, LH-4, LH-5, LH-7). |
| LH-3 | Closed in ca0c151 (published) — CSS not split, and why, as the item allows; the record is in that commit. |
| LH-4 | Built and published in ca0c151 — meta description and source maps. (The maps' later move off the CDN is XSEC-2's follow-on.) |
| LH-5 | Built and published in ca0c151 — installable manifest and icons; no service worker, by choice (recorded in the commit). |
| LH-7 | Done in ca0c151 (published) — the manual checks found one real fault, the phone Tab order, fixed in the same commit. |
| AD2-2 | Built and published in 13b14bc — events default to the Student Mental Health Hub when no location is given. |
| AD2-3 | Built and published in 68ece1e — Open Agenda on every weekly meeting from its own link (AD2-3, AD2-8). |
| AD2-5 | Built and published in 8f01003 — adding a badge is a four-step wizard: Details, Appearance, Earning, Review (AD2-5). |
| AD2-6 | Built and published in dc56a3f — Admin › Events opens on today and later; Show Past Events lists the rest in their own section (AD2-6). |
| AD2-7 | Built and published in 4ce6fd0 — the Edit button stays in the screen's bottom-right corner, and no pop-up can strand it or the editing bar. |
| AD2-8 | Built and published in 68ece1e — a Topic control in the Resources filters (AD2-3, AD2-8). |
| AD2-9 | Built and published in 1feb573 — Start of Year round-trips the whole events file and never loses a contact, a training note or a built-in's own words (AD2-9). |
| AM4-1 | Built and published in 67d3645 — every pop-up's words editable in place (AM4-1, AM4-2, AD4OCT-2b). |
| AM4-2 | Built and published in 67d3645 — edit mode can no longer strand anyone (AM4-1, AM4-2, AD4OCT-2b). |
| AM4-3 | Built and published in 95c1160 — the copy review: a writing pass over the run's own wording, and one workbook with a checked round trip (AM4-3). |
| AM4-4 | Built and published in c84d163 — both quizzes simplified stage by stage, with full-page play beside the pop-up and a practice round for Compass. |
| AM4-5 | Built and published in c84d163 and 981a3ee — less scrolling during play in both quizzes. |
| AM4-6 | Built and published in c84d163 — full-page play alongside the pop-up. |
| AM4-7 | Built as CH-8 and published in 8055b42 — Change History in his order (AM4-7, CH-8). This row pointed there. |
| CH-8 | Built and published in 8055b42 — Change History arranged around the admin's tasks; its built-in words regenerated in 267f205. |
| AM4-8 | Built and published in c84d163 — the Compass practice round under How to play, skippable and replayable. |
| AM6-2 | Built and published in ae84798 — the leaderboard is one board in two sizes, opening on Combined and All Time, with a podium and faces. |
| AM6-3 | Built and published in b33b6ed — Recognition gets three wizards: Set Up Recognition, Set Up Earning and the Shop, Set Up the Leaderboards (AM6-3, AM6-4, AM6-9). |
| AM6-4 | Built and published in b33b6ed — Recognition gets three wizards: Set Up Recognition, Set Up Earning and the Shop, Set Up the Leaderboards (AM6-3, AM6-4, AM6-9). |
| AM6-9 | Built and published in b33b6ed — Recognition gets three wizards: Set Up Recognition, Set Up Earning and the Shop, Set Up the Leaderboards (AM6-3, AM6-4, AM6-9). |
| AM6-5 | Built and published in cb62dfe — Set Up the Games: Compass's round size and familiar/new/review mix, Who's That Badger?'s featured mode, and the weekly invitations. |
| AM6-6 | Built and published in 8fc270e — Recognition's awards are guided: Award Points and Coins, Award a Badge with the server's preview, Edit a Badge (AM6-6, AM6-7). |
| AM6-7 | Built and published in 8fc270e — Recognition's awards are guided: Award Points and Coins, Award a Badge with the server's preview, Edit a Badge (AM6-6, AM6-7). |
| AM6-8 | Built and published in a521539 — Challenges are guided: Set Up a Challenge creates or edits one, and Choose Winners settles it, ties and no winner included. |
| AM6-11 | Complete 6 Oct 2026 — the refreshed copy-review workbook (17,280 rows, 34 tabs) with an untouched read-back of both files; the two keys with two wordings fixed in 76eb252 (tracker row in his resume section). |
| BC-14 | Built and published in cf7c1b2 — Compass approval follows the wording: a reworded question returns to draft, and Approve Selected approves many with each one's evidence (BC-14, BC-15). |
| BC-15 | Built and published in cf7c1b2 — Compass approval follows the wording: a reworded question returns to draft, and Approve Selected approves many with each one's evidence (BC-14, BC-15). |
| ORG-1 | Built and published in 5856391 — Org Chart and Organizational Design, the chart drawn from the roster by his reporting lines (ORG-1 to ORG-8); later refined by AM7-7 and AM10. |
| ORG-2 | Built and published in 5856391 — Org Chart and Organizational Design, the chart drawn from the roster by his reporting lines (ORG-1 to ORG-8); later refined by AM7-7 and AM10. |
| ORG-3 | Built and published in 5856391 — Org Chart and Organizational Design, the chart drawn from the roster by his reporting lines (ORG-1 to ORG-8); later refined by AM7-7 and AM10. |
| ORG-4 | Built and published in 5856391 — Org Chart and Organizational Design, the chart drawn from the roster by his reporting lines (ORG-1 to ORG-8); later refined by AM7-7 and AM10. |
| ORG-5 | Built and published in 5856391 — Org Chart and Organizational Design, the chart drawn from the roster by his reporting lines (ORG-1 to ORG-8); later refined by AM7-7 and AM10. |
| ORG-6 | Built and published in 5856391 — Org Chart and Organizational Design, the chart drawn from the roster by his reporting lines (ORG-1 to ORG-8); later refined by AM7-7 and AM10. |
| ORG-7 | Built and published in 5856391 — Org Chart and Organizational Design, the chart drawn from the roster by his reporting lines (ORG-1 to ORG-8); later refined by AM7-7 and AM10. |
| ORG-8 | Built and published in 5856391 — Org Chart and Organizational Design, the chart drawn from the roster by his reporting lines (ORG-1 to ORG-8); later refined by AM7-7 and AM10. |
| AM8-1 | Built and published in f002282 and 8baee10 — every mode a choice of its own in both games. |
| AM8-2 | Built and published in f002282 and 8baee10 — a chosen mode holds; Mix It Up varies it. |
| AM8-3 | Built and published in 6d4f543 — Compass questions audited: 142 rewritten with believable wrong answers from their own field, each back to draft. |
| AM8-4 | Built and published in d26a5ec and ae58211 — neither game serves the same thing again too soon. |
| AM8-5 | Built and published in f002282 and 8baee10 — the mode choice folded into the existing Play and start screens; no second surface. |
| AM10-1 | Built and published in c488932 — the chart draws only right-angle reporting lines, Peer Facilitators beneath each lead as one person, teams and second lines as chips (AM10-1 to AM10-6, AM7-25). |
| AM10-2 | Built and published in c488932 — the chart draws only right-angle reporting lines, Peer Facilitators beneath each lead as one person, teams and second lines as chips (AM10-1 to AM10-6, AM7-25). |
| AM10-3 | Built and published in c488932 — the chart draws only right-angle reporting lines, Peer Facilitators beneath each lead as one person, teams and second lines as chips (AM10-1 to AM10-6, AM7-25). |
| AM10-4 | Built and published in c488932 — the chart draws only right-angle reporting lines, Peer Facilitators beneath each lead as one person, teams and second lines as chips (AM10-1 to AM10-6, AM7-25). |
| AM10-5 | Built and published in c488932 — the chart draws only right-angle reporting lines, Peer Facilitators beneath each lead as one person, teams and second lines as chips (AM10-1 to AM10-6, AM7-25). |
| AM10-6 | Built and published in c488932 — the chart draws only right-angle reporting lines, Peer Facilitators beneath each lead as one person, teams and second lines as chips (AM10-1 to AM10-6, AM7-25). |
| AM7-1 | Built and published in dac466c — the footer loses the blank band where the Edit button cannot reach it. |
| AM7-2 | Built and published in 77f03a7 — test accounts that members never see (AM7-2, AM7-19). |
| AM7-3 | Built and published in f002282 — Back to Resources on Compass Play. |
| AM7-4 | Built and published in f002282 — Compass Play is one centred column with every mode its own choice. |
| AM7-5 | Built and published in 2eeb5df — the Resource Finder puts a fresh set first on each visit, holding that order for the whole visit (AM7-5). |
| AM7-6 | Built and published in dac466c — the event pop-up's wording when there is no sign-up (with AM7-1 in that commit). |
| AM7-7 | Built and published in dda8877 — the org chart opens around the member, goes full screen, the Executive Director's associate directors on the left. (AM7-7). |
| AM7-8 | Built and published in dda8877 — the org chart opens around the member, goes full screen, the Executive Director's associate directors on the left. (AM7-8). |
| AM7-9 | Built and published in 1542892 — the org chart counts a SPILL role, draws the Workshops and Programs coordinators where they work, and shows Wellness & Support's structure. |
| AM7-10 | Built and published in dda8877 and 1542892 — org chart customization in Admin, the three kinds of change kept apart and labelled. |
| AM7-11 | Built and published in 1542892 — the org chart counts a SPILL role, draws the Workshops and Programs coordinators where they work, and shows Wellness & Support's structure. |
| AM7-12 | Built and published in 1542892 — the org chart counts a SPILL role, draws the Workshops and Programs coordinators where they work, and shows Wellness & Support's structure. |
| AM7-13 | Built and published in 1542892 — the org chart counts a SPILL role, draws the Workshops and Programs coordinators where they work, and shows Wellness & Support's structure. |
| AM7-14 | Built and published in dda8877 — the org chart opens around the member, goes full screen, the Executive Director's associate directors on the left. (chart title and treatment, AM7-14). |
| AM7-15 | Built and published in dda8877 — the org chart opens around the member, goes full screen, the Executive Director's associate directors on the left. (View in Org Chart on every profile, AM7-15). |
| AM7-16 | Built and published in 8042760 — profiles show Instagram and LinkedIn beside Email; his ruling of 16 Oct 2026 records “Already done” for this year's links, and the 2B notice bullet shipped in 1477bfa. |
| AM7-17 | Built and published in dda8877 — the org chart opens around the member, goes full screen, the Executive Director's associate directors on the left. (chart buttons in the People header, AM7-17). |
| AM7-18 | Built and published in 8042760 — Admin › People leads with Graduation Information and its tools (AM7-18). |
| AM7-19 | Built and published in 77f03a7 — Change History lists only what really changed (AM7-2, AM7-19); its check hardened in 628b38a and 6be649e. |
| AM7-20 | Built and published in 8baee10 and f002282 — keyboard play across both games. |
| AM7-21 | Built and published in af0e606 — both game tutorials match the screens as they are: starting and resuming, a practice question by key, feedback and help. |
| AM7-22 | Built and published in 992f14b — the walkthrough shows the site as it is now, never blocks the page, and steps aside for editing or a game (AM7-22). |
| AM7-23 | Built and published in 8042760 — the org chart has a setup wizard (AM7-23 in that commit). |
| AM7-24 | Built and published in 1542892 — the org chart counts a SPILL role, draws the Workshops and Programs coordinators where they work, and shows Wellness & Support's structure. (person-specific reporting exceptions, AM7-24). |
| AM7-25 | Built and published in c488932 — a chart that is easier to understand: right-angle lines, facilitators beneath their leads, chips for teams and second lines (AM7-25). |
| AM7-26 | Built and published in dda8877 — the org chart opens around the member, goes full screen, the Executive Director's associate directors on the left. (from a chart node to the profile, AM7-26). |
| SWP-1 | Complete 5 Oct 2026 (BATCH-38) — the flood ceiling covers forgot-password and first-account setup. Complete in the sweep's own batches, 5–6 Oct 2026, and published; the full evidence paragraph is in the archived copy and `_xfer/sweep-20261005/`. |
| SWP-2 | Complete 5 Oct 2026 (BATCH-38) — restore writes only the keys a restore point may hold (backupKeyOk). Complete in the sweep's own batches, 5–6 Oct 2026, and published; the full evidence paragraph is in the archived copy and `_xfer/sweep-20261005/`. |
| SWP-3 | Complete 5 Oct 2026 (BATCH-39) — migration 023's shape CHECKs; its VALIDATE statements were run on the live database 16 Oct 2026 (AM12-11). Complete in the sweep's own batches, 5–6 Oct 2026, and published; the full evidence paragraph is in the archived copy and `_xfer/sweep-20261005/`. |
| SWP-4 | Complete 5 Oct 2026 (BATCH-40) — one prototype-key refusal in front of every computed-key write. Complete in the sweep's own batches, 5–6 Oct 2026, and published; the full evidence paragraph is in the archived copy and `_xfer/sweep-20261005/`. |
| SWP-5 | Complete 5 Oct 2026 (BATCH-38) — hiding a link sets an absolute state. Complete in the sweep's own batches, 5–6 Oct 2026, and published; the full evidence paragraph is in the archived copy and `_xfer/sweep-20261005/`. |
| SWP-6 | Complete 5 Oct 2026 (BATCH-39) — merged faces archived under photoarch:, out of the boot scan; archived, never deleted. Complete in the sweep's own batches, 5–6 Oct 2026, and published; the full evidence paragraph is in the archived copy and `_xfer/sweep-20261005/`. |
| SWP-7 | Complete 5 Oct 2026 (BATCH-39) — the three sanitisers kept as three jobs; the Mock twinned to the server's algorithm. Complete in the sweep's own batches, 5–6 Oct 2026, and published; the full evidence paragraph is in the archived copy and `_xfer/sweep-20261005/`. |
| SWP-58 | Complete 5 Oct 2026 (BATCH-39) as AUTHZ-2 — training plans stay inside the director's own directorate. Complete in the sweep's own batches, 5–6 Oct 2026, and published; the full evidence paragraph is in the archived copy and `_xfer/sweep-20261005/`. |
| SWP-59 | Complete 5 Oct 2026 (BATCH-39) as AUTHZ-5 — a hidden module cannot be opened by its address. Complete in the sweep's own batches, 5–6 Oct 2026, and published; the full evidence paragraph is in the archived copy and `_xfer/sweep-20261005/`. |
| SWP-8 | Complete 6 Oct 2026 — already true, verified in the demo. Complete in the sweep's own batches, 5–6 Oct 2026, and published; the full evidence paragraph is in the archived copy and `_xfer/sweep-20261005/`. |
| SWP-9 | Complete 6 Oct 2026 — already true, measured. Complete in the sweep's own batches, 5–6 Oct 2026, and published; the full evidence paragraph is in the archived copy and `_xfer/sweep-20261005/`. |
| SWP-10 | Complete 6 Oct 2026 (Batch 49) — Summer 2026 hours gone from the repo's catalog. Complete in the sweep's own batches, 5–6 Oct 2026, and published; the full evidence paragraph is in the archived copy and `_xfer/sweep-20261005/`. |
| SWP-11 | Complete 6 Oct 2026 — the month view's memory is intended, and recorded so. Complete in the sweep's own batches, 5–6 Oct 2026, and published; the full evidence paragraph is in the archived copy and `_xfer/sweep-20261005/`. |
| SWP-12 | Complete 6 Oct 2026 (Batch 49). Complete in the sweep's own batches, 5–6 Oct 2026, and published; the full evidence paragraph is in the archived copy and `_xfer/sweep-20261005/`. |
| SWP-13 | Complete 6 Oct 2026 (Batch 49) — with a Choice. Complete in the sweep's own batches, 5–6 Oct 2026, and published; the full evidence paragraph is in the archived copy and `_xfer/sweep-20261005/`. |
| SWP-14 | Complete 6 Oct 2026 — already true. Complete in the sweep's own batches, 5–6 Oct 2026, and published; the full evidence paragraph is in the archived copy and `_xfer/sweep-20261005/`. |
| SWP-15 | Complete 6 Oct 2026 — already true. Complete in the sweep's own batches, 5–6 Oct 2026, and published; the full evidence paragraph is in the archived copy and `_xfer/sweep-20261005/`. |
| SWP-16 | Complete 6 Oct 2026 — already true. Complete in the sweep's own batches, 5–6 Oct 2026, and published; the full evidence paragraph is in the archived copy and `_xfer/sweep-20261005/`. |
| SWP-18 | Complete 6 Oct 2026 (AM12-15, Batch 5) — verify_v8_checks archived to archive/gates-20261006/ and dropped. Complete in the sweep's own batches, 5–6 Oct 2026, and published; the full evidence paragraph is in the archived copy and `_xfer/sweep-20261005/`. |
| SWP-19 | Built 6 Oct 2026 (Batch 50) — coverage reads the real backend, and ops/check.mjs runs it in every check since. Complete in the sweep's own batches, 5–6 Oct 2026, and published; the full evidence paragraph is in the archived copy and `_xfer/sweep-20261005/`. |
| SWP-20 | Built 6 Oct 2026 (Batch 50) — the broken calibration string replaced; cal_integrity 5/5 at AM12-15. Complete in the sweep's own batches, 5–6 Oct 2026, and published; the full evidence paragraph is in the archived copy and `_xfer/sweep-20261005/`. |
| SWP-21 | Complete 6 Oct 2026 (AM12-15, Batch 5) — cal_placeholders re-anchored; 5/5. Complete in the sweep's own batches, 5–6 Oct 2026, and published; the full evidence paragraph is in the archived copy and `_xfer/sweep-20261005/`. |
| SWP-25 | Complete 6 Oct 2026 (AM12-15, Batch 5) — one H8 ceiling, 144, in gates/measured.json. Complete in the sweep's own batches, 5–6 Oct 2026, and published; the full evidence paragraph is in the archived copy and `_xfer/sweep-20261005/`. |
| SWP-32 | Complete 6 Oct 2026 (Batch 51) — the build and deploy doc covers dashboard-only settings. Complete in the sweep's own batches, 5–6 Oct 2026, and published; the full evidence paragraph is in the archived copy and `_xfer/sweep-20261005/`. |
| SWP-33 | Complete 6 Oct 2026 (Batch 51) — the pre-commit hook is installed automatically. Complete in the sweep's own batches, 5–6 Oct 2026, and published; the full evidence paragraph is in the archived copy and `_xfer/sweep-20261005/`. |
| AM11-1 | Done 5 Oct 2026 — the amendment folded into this queue as AM11-1 to AM11-15 with its coverage table (3976dea); the table's role passed to Amendment 12's own accounting and this file's status lines. |
| AM11-2 | Built and published in 5c5db19 — the org chart is its own page and its design can be edited; Learning Games has a page; nav icons stay at every width (AM11-2, the skeleton audit's fixes). |
| AM11-3 | Built and published in 9fddc30 — the mirror audit's fixes: a round no longer jumps the page on a phone, and the home, account and org-chart headings are named for screen readers (AM11-3, AM11-4). |
| AM11-4 | Done — the Lighthouse measurement finished and recorded in 9abeaf3 (before, mid-run and after, five runs each). The remaining performance work is LH-1's app.js split, still open. |
| AM11-5 | Built and published in 5c5db19 — the org chart is its own page and its design can be edited; Learning Games has a page; nav icons stay at every width (AM11-5, One Learning Games destination). |
| AM11-6 | Built and published in b7979b4 — choosing a mode is a set of tiles with three recommended; its walk ran 25 passed, 0 failed on the published build. |
| AM11-7 | Built and published in b7979b4 — leaving a game part-way asks one centred question in both games; rounds resume (AM11-7). |
| AM11-8 | Built and published in 6b5193b — How to Play sits in every game's header, and its tutorial is a few short steps you can tap through (AM11-8). |
| AM11-9 | Built and published in 5c5db19 — the org chart is its own page and its design can be edited; Learning Games has a page; nav icons stay at every width (AM11-9, the org chart as a dedicated page). |
| AM11-10 | Built and published in 5c5db19 — the org chart is its own page and its design can be edited; Learning Games has a page; nav icons stay at every width (AM11-10); suite_org ran 78 passed, 0 failed. |
| AM11-11 | Built and published in 5c5db19 — the org chart is its own page and its design can be edited; Learning Games has a page; nav icons stay at every width (AM11-11, navigation and profile icons). |
| AM11-12 | Done 6 Oct 2026 — the independent review of the accepted overnight scope ran, and its defects were fixed and published in 75b8b73. |
| AM11-13 | Done 6 Oct 2026 — 21 items archived reversibly, hashed and indexed (the section's status table). |
| AM11-14 | Complete 6 Oct 2026 — journey 87/0 and item walks 457/0 on the published code; check.mjs --browser everything passed; the copy review refreshed (the section's status table). |
| AM12-1 | Built and published 6 Oct 2026 (6843160) — campus map markers sit on their buildings at every zoom; marker probe 49/0 at 1280 and 390 (the section's status table). |
| AM12-2 | Built and published 6 Oct 2026 (6843160) — one completion state drives ribbon, box and buttons; row probe 66/0 at 1280 and 390 (the section's status table). |
| AM12-3 | Built 6 Oct 2026, Batch 3, and published — Compass and Who's That Badger? simplified: controls on the home 17 → 5 and 8 → 3, one primary each (the section's status table). |
| AM12-4 | Built 6 Oct 2026, Batch 2, and published — Find That Building! as its own game: own card, page and board; pin-drop scored by distance in both halves (the section's status table). |
| AM12-5 | Built 6 Oct 2026, Batch 3, and published — compact icon buttons with names and tooltips, one component in the game headers, the org chart and the campus map (the section's status table). |
| AM12-6 | Built 6 Oct 2026, Batch 3, and published — the games as tiles in the pop-up and on the page; the boards' tabs fit every phone (the section's status table). |
| AM12-7 | Built 6 Oct 2026, Batch 4, and published — every member-facing string editable (the section's status table). |
| AM12-8 | Built 6 Oct 2026, Batch 4, and published — the org chart refreshed and the maintainers' notice removed and archived with an index line (the section's status table). |
| AM12-9 | Built 6 Oct 2026, Batches 3–4, and published — the consistency sweep: eleven pages read at 1280 and 390, five faults fixed (the section's status table). |
| AM12-10 | Conditions met 6 Oct 2026, Batch 2, and his press made that evening (the section's status table); the crisis questions' exclusion was ruled and built 16 Oct 2026 (DEC-COMPASS-CRISIS, in the item): “Keep them out for good”. |
| AM12-11 | Done 16 Oct 2026 — PT-2 read, NL3OCT-2 already current, and migration 023's six checks validated on the live database by his run from the laptop (the section's status table) and the item's 16 Oct record. |
| AM12-12 | Built 6 Oct 2026, Batch 2, and published — one account opens the Concerns tracker, one address in both halves; suite_safety 210/0 (the section's status table). |
| AM12-13 | Ready 6 Oct 2026 — the skill-sync hand-off files written and run on a copy (the section's status table); the account-side step itself is AM11-15, still open. |
| AM12-14 | Superseded 6 Oct 2026 by his AM13 ruling — “The events layout is fine, supercede and close other queued items” (the section's status table). |
| AM12-15 | Built 6 Oct 2026, Batch 5, and published — the audit runner repaired; it also closed SWP-18, SWP-21 and SWP-25 (the section's status table). |
| AM12-16 | Built 6 Oct 2026, Batch 6, and published — building records 40 → 80, with 160 new draft questions; the 156 approved ones unchanged (the section's status table). |
| GOALS-7OCT | Built and published 7 Oct 2026 — 57108e9 (the goals card's room, bigger title, changeable icon), 4e581b0 (round 2) and 779abdc (round 3, the import template). |
| REWARDS-7OCT | Built and published 7 Oct 2026 — members are paid for every event and every Compass question; the stopped payments paid back in 99e9d3c (round 4), limits as settings in round 5 (Batch 16). |
| REPORTS-7OCT | Built 8 Oct 2026 (Batch 19) — an ID on every quiz question, and Report an Issue collected in Admin (the item's Round 1). |
| GOALS-DAY | Built and published in 2f1537f — a goal's day is Chicago's: its deadline, its start and its updates, in both halves (proof in the item, 7 Oct 2026). |
| REPORT-POINTS | Built 8 Oct 2026 (Batch 20) — points for reporting an issue (the item's Round 1). |
| HEADER-NAME | Built 8 Oct 2026 (Batch 21) — the Badger Supports name beside the mark is back (the item's Round 1). |
| GOALS-ROLE | Built and published in 531d256 — goals on by default for Executive, Directors and Staff only (the item's Round 1). |
| PW-GEN | Built 8 Oct 2026 (Batch 23) — generate a six-digit starting password (the item's Round 1). |
| WELCOME-EMAIL | Built 9 Oct 2026 (Batch 26) — welcome emails for new accounts, with a review pop-up before any send; opens counting came later as EMAIL-OPENS (the item's Round 1). |
| POINTS-NONGAME | Built and published 9 Oct 2026 in 19ad4b6 (Batch 31) — points ten times over for taking part (the item's Round 1). |
| SPILL-INTRANET | Built 9 Oct 2026 (Batch 30) on its own branch and published with the push — b261f41 and 08558e9; his six SPILL roles and the People filter in Round 2, and SPILL roles stay visible to members (his answer, 9 Oct). |
| SOCIAL-LINKS | Built and published 9 Oct 2026 in 19ad4b6 (Batch 31) — Badger Supports' Instagram and LinkedIn buttons. |
| ORG-CHART | Built 9 Oct 2026 (Batch 27) — the Managing Director beside the Executive Director; Round 2 built 16 Oct 2026 at his ruling “Remove the words too” (the item's rounds). |
| ORG-ZOOM-390 | Built and published 9 Oct 2026 in 19ad4b6 (Batch 31) — the org chart's zoom buttons no longer sit over the top-right card on a phone. |
| GOALS-HOME | Built and published in 9b9a94c (Batch 28) — Home's goals card styled like the Goals page. |
| ANN-POPUPS | Built 9 Oct 2026 (Batch 29) — announcement pop-ups: the right colours, and no border cut off (the item's Round 1). |
| HEART-WHITE | Built 8 Oct 2026 (Batch 25) — the heart in the red hand is white (the item's Round 1). |
| ORG-SPILL-AD | Built and published 9 Oct 2026 in 19ad4b6 (Batch 31) — the SPILL head in the Associate Director of SPILL post, not a second box. |
| SPILL-STATUS | Built and published 9 Oct 2026 in 19ad4b6 (Batch 31) — Badger SPILL's status line and supporter ID on a person's Admin page. |
| MAP-SCROLL | Built and published 9 Oct 2026 in 19ad4b6 (Batch 31) — drag, scroll and pinch the map in the map games. |
| SPILL-PROFILE | Built and published in 9830572 (Batch 32) — an applicant's account starts with their own onboarding answers, in blank fields. |
| SPILL-OWN-STATUS | Built 9 Oct 2026 (Batch 33) — a member sees their own Badger SPILL status and supporter ID on My Account (the item's Round 1). |
| SPILL-CARD-BLUE | Built 10 Oct 2026 (Batch 34) — a person in the Badger SPILL directorate is drawn in SPILL blue (the item's Round 1). |
| MERGE-KEEP-PASSWORD | Built 10 Oct 2026 (Batch 34) — merging two accounts keeps the kept account's own password (the item's Round 1). |
| EMAIL-CONNECT | Built 10 Oct 2026 (Batch 34) — the automatic emails call the site Connect (the item's Round 1). |
| NOTICE-POPUP | Built 10 Oct 2026 (Batch 35) — the privacy and terms agreement opens as a pop-up in the middle of the screen (the item's Round 1). |
| SPILL-SSO-PAGE | Built 10 Oct 2026 (Batch 36) — the Badger SPILL sign-in page in Badger SPILL's own look (the item's Round 1). |
| SPILL-ADMIN | Built and published in b64f34a (Batch 37) — one account holds SPILL Admin (the item's Round 1). |
| EDIT-SEARCH | Built 10 Oct 2026 (Batch 39); Round 2 built 11 Oct (Batch 56); Round 3 built 16 Oct 2026 at his ruling “Yes, find them all” (the item's rounds). |
| COPY-INDEX-SPAN | Built 10 Oct 2026 (Batch 46); Round 2 built 16 Oct 2026 at his answer “Only when editing” (the item's rounds). |
| NO-COLOUR-BARS | Built and published in 1667908 (Batch 40) — no decorative colour bars; Rounds 2–3 built 10 Oct 2026 (Batches 42–43) (the item's rounds). |
| SPILL-MASTER-ADMIN | Built and published in 1667908 — a SPILL master admin is routed to Badger SPILL. |
| GOALS-PROGRESS-WITH-GOALS | Built and published in a6d279c — Goals Progress opens on people with current goals (31 Oct 2026, in the item). |
| PLATFORM-REVIEW | Reviewed 10 Oct 2026 (Batch 41); his nine picks became their own items and were built from Batch 42 on (SOY-SPILL-ROLES, OWNERS-NAMED, HANDOVER-ROWS, RUNBOOK-SOY, GRANTS-LIST, MODULE-ADDRESSES, SOY-HELP). |
| SOY-SPILL-ROLES | Built 10 Oct 2026 (Batch 45) — the year's People sheet makes each member's SPILL roles what the file says (the item's Round 1). |
| OWNERS-NAMED | Written in 16 Oct 2026 with his answer — “I hold all five, no second yet” (the item's record). The missing second holder is a recorded fact, not a build step. |
| HANDOVER-ROWS | Built 10 Oct 2026 (Batch 47) — the SPILL pairing, SPILL Admin, the Concerns Tracker and the two Apps Scripts are handover rows (the item's Round 1). |
| RUNBOOK-SOY | Built 10 Oct 2026 (Batch 47) — the operator handbook describes the start of the year as it is now (the item's Round 1). |
| GRANTS-LIST | Built 10 Oct 2026 (Batch 48) — People lists who holds each Additional Permission (the item's Round 1). |
| MODULE-ADDRESSES | Built 10 Oct 2026 (Batch 51) — the five outside-site tiles take their address from Link Addresses (the item's Round 1). |
| SOY-HELP | Built 11 Oct 2026 (Batch 52) — the Start of Year workbook explains every column (the item's Round 1). |
| SOY-WELCOME | Built 11 Oct 2026 (Batch 53) — the wizard opens the welcome review for the accounts it creates (the item's Round 1). |
| SOY-INACTIVE-COUNT | Built 16 Oct 2026 — the upload review counts only the people a file makes inactive (the item's Round 1). |
| ORG-SPILL-HUE | Built 11 Oct 2026 (Batch 55) — the org chart draws Badger SPILL in SPILL blue and names it in the key (the item's Round 1). |
| VERSION-HISTORY | Shipped into the file 16 Oct 2026 at his answer “Update it and ship it” (the item's record) — Version History says what changed since 6 October. |
| SPILL-AI-POLICY-ACCEPTANCE | Built 10 Oct 2026 (Batch 44); Round 2 built 16 Oct and Round 3 built 17 Oct 2026 (the item's rounds) — agreeing to the SPILL AI Policy on Badger SPILL clears it here. |
| POPUP-STYLE | Built 10 Oct 2026 (Batch 50); Round 2 built 16 Oct 2026 at his ruling “Bring both to 44px” (the item's rounds). |
| EVENTS-FILE-HUE | Built 11 Oct 2026 (Batch 57) — uploading the events file keeps the colour a type or role was given (the item's Round 1). |
| ORGD-SPILL-STYLE | Built 11 Oct 2026 (Batch 58) — an Organizational Design directorate can be given SPILL blue (the item's Round 1). |
| SPILL-ADMIN-TWO | Built and published in 67fb99e (Batch 60) — two accounts can hold SPILL Admin at once, in both halves. |
| LEGAL-RESPONSIBILITIES | Built 11 Oct 2026 (Batch 62) — the legal page says what Badger Supports decides and what Friends provides, in his wording (the item's Round 1). |
| LEGAL-CHIPS | Built 11 Oct 2026 (Batch 61) — the legal page draws no row of section chips (the item's Round 1). |
| CONNECT-NEW-SUPPORTER | Built 11 Oct 2026 (Batch 63) — a new Student Supporter starts filled in and stays off People until activated (the item's Round 1). |
| EMAIL-OPENS | Built 16 Oct 2026 (addendum 14) — every email Connect and the newsletter send counts its opens, by type (the item's Round 1). |
| PHOTO-SPILL | Built 16 Oct 2026; Round 2 built 17 Oct 2026 at his request (the item's rounds) — a SPILL member's uploaded Connect photo reaches Badger SPILL, and nobody else's does. |
| SPILL-SELECT-ALL | Built 16 Oct 2026 — Select All and Clear All on the Badger SPILL Resource List (the item's Round 1). |
| NL3OCT-2 | Closed by AM12-11, Done 16 Oct 2026 — NL3OCT-2 already current at 6 Oct, and its live side confirmed in that item's completion (Amendment 12 status table). |
| TOK-1 | Built 16 Oct 2026 at his ruling “Just the mistakes and exact matches” — three mistaken values read their tokens; printed pages use the site's own ink and rule colour (7f2d8f2; Round 1 in the item). |
| TOK-2 | Built 16 Oct 2026 with TOK-1 — nine hand-typed colours read the token that already holds the same value (5478cc9). |
| TOK-3 | Closed by his ruling of 16 Oct 2026 — “Just the mistakes and exact matches (Recommended)”: TOK-1 and TOK-2 were built; this one was not, and is closed. |
| TOK-4 | Closed by his ruling of 16 Oct 2026 — “Just the mistakes and exact matches (Recommended)”: TOK-1 and TOK-2 were built; this one was not, and is closed. |
| TOK-5 | Closed by his ruling of 16 Oct 2026 — “Just the mistakes and exact matches (Recommended)”: TOK-1 and TOK-2 were built; this one was not, and is closed. |
| TOK-6 | Closed by his ruling of 16 Oct 2026 — “Just the mistakes and exact matches (Recommended)”: TOK-1 and TOK-2 were built; this one was not, and is closed. |
| TOK-7 | Closed by his ruling of 16 Oct 2026 — “Just the mistakes and exact matches (Recommended)”: TOK-1 and TOK-2 were built; this one was not, and is closed. |
| TOK-8 | Closed by his ruling of 16 Oct 2026 — “Just the mistakes and exact matches (Recommended)”: TOK-1 and TOK-2 were built; this one was not, and is closed. |
| SEPT-1 | Closed by his ruling of 16 Oct 2026 — option C (one rule that narrows text) chosen as a reading rule; nothing was written to the site for it (the item's own record). |
| SEPT-2 | Closed — the measure stays 62ch (his ruling of 16 Oct 2026 and the item's closure note). |
| SEPT-3 | Built 16 Oct 2026 at his ruling “Fix it” — a restore from the safety copy never overwrites the safety copy (7e82217). |
| SEPT-4 | Closed by his ruling of 16 Oct 2026 — “Keep 60”: the sign-in ceiling stays 60 a minute per network. |
| EVENTS-FILE-MOCK | Built 11 Oct 2026 (Batch 59) and merged to main in b0b66ee — the preview's events upload reads the weekly, type and role sheets, as the site does (1e15efa). |
| VOL-SIGNUPS | Built 19–20 Oct 2026 and published 20 Oct 2026 — volunteer sign-ups on Connect: roles, times, places, emails from directors@ (the item's Rounds 1–2). |
| PLAT-C5 | Round 3 written 2 Nov 2026 — the report at Admin/Handoffs/active/CONNECT-SESSION-3/PLAT-C5-REPORT-2026-11-02.md holds the map of what the platform can do for later programs (2 current, 4 partial, 1 missing, per the item's record); no new subscriptions. |
| AUDIT-1 | Built and published in 3d349cc, 30 Oct 2026 — a late reply never saves for the wrong account; Accept lines pass in ops/browser_check.mjs. Its leftover (the other Admin › person writes) is in AUDIT-AFTER. |
| AUDIT-2 | Built and published in b100a36, 30 Oct 2026 — two saves to one person both keep, and an unrelated edit never re-enables a suspended account; Accept lines pass in ops/suite_safety.mjs. |
| AUDIT-3 | Built and published in f8e26c2 and 8f98775, 30–31 Oct 2026 — a merge keeps every record of the absorbed account, and a merge pressed again ends as one merge. |
| AUDIT-4 | Built and published in f5091a0, 30 Oct 2026 — an unchanged backup restores to the same accounts; Accept lines pass in ops/suite_backup.mjs. The tables left out of the backup, each with a decision, are in AUDIT-AFTER. |
| AUDIT-5 | Built and published in 491adf2, 8f98775 and 2ade7ad — a Super Admin always remains, and every request reads the person's current tier. |
| AUDIT-6 | Built and published in 4df0ee1, 31 Oct 2026 — page copy, training decisions and event edits keep both overlapping saves. The unguarded writers (theme, ovimg:, five training writers) are in AUDIT-AFTER. |
| AUDIT-7 | Built and published in 1008235, 2 Nov 2026 — a goal ends in one state, and saving applies the same deadline as reading; Accept lines pass in ops/suite_safety.mjs. A grace period was not added. **His first ruling of 11 Nov 2026 closed this with no grace period; his later ruling of 11 Nov 2026 superseded it — a grace period is being built. See GOAL-GRACE in Priority 2.** |
| AUDIT-8 | Built and published in 1008235, 2 Nov 2026 — one rule says Staff, Volunteer or Advisor on People, and an unknown role never claims a lead title; Accept lines pass in ops/suite_org.mjs. **Closed by his ruling of 11 Nov 2026 — associate directors stay in People's Staff group, and the shipped behaviour stands.** The question was recorded in SESSION3-AFTER line 5. |
| AUDIT-9 | Built and published in 1008235, 2 Nov 2026 — the chart's SPILL filter, its directorate and Find Me agree with People's list. Left, in SESSION3-AFTER: the chart's search box still finds only line-management nodes. |
| AUDIT-10 | Built and published in c5a35b9, 31 Oct 2026 — My Account shows the current saved profile and its saved title; Accept lines pass in ops/browser_check.mjs. |

## Completed and archived 13 November 2026 — queue-records cleanup

Each item below was verified complete from evidence — its entry records its own closure (Sessions 12–14, 11 November 2026) and its build commit is an ancestor of published main — then moved here out of the open queue in the overnight records cleanup Nicholas directed on 13 November 2026. The full text of every item is in `Admin/_archive/QUEUE-before-cleanup-2026-11-13.md` in the working folder (outside this repo — the pre-commit guard refuses a full queue copy inside it) and in git history at `00b4699`, the head this cleanup branched from. Two corrections ride with this cleanup: MAIL-CENTER's stale "nothing pushed" sentence is corrected in its entry, which stays in PRIORITY 5d (its last bullet already recorded the publish), and the `PUBLIC_SSO_CLIENTS` owner action at the end of this file is marked done on the morning's live proof.

| Item | Evidence |
|---|---|
| WM-1 | Closed, Session 13, 11 November 2026 — the spec stands amended to the shipped shape on the ten accepted points, and the two kept points are built (commit `2ce4187`). Published in merge pass 2 (`95637d4`, 12 November 2026). |
| GOAL-GRACE | Complete 11 November 2026 (Session 13, commit `fe91ec6`); the live configuration check closed 12 November 2026 — the grace stands at its built default, 3 days. Published in merge pass 2 (`95637d4`, 12 November 2026). |
| PSG-1 | Closed 11 November 2026 (Session 12), on evidence — the roster derivation confirmed as the only one in the code as it stands; complete since the 5 October 2026 sweep. Published in merge pass 2 (`95637d4`, 12 November 2026). |
| PSG-2 | Closed, Session 12, 11 November 2026 (commits `26e6265`, `e39f740`). Published in merge pass 2 (`95637d4`, 12 November 2026). |
| PSG-3 | Closed, Session 12, 11 November 2026 (commit `a79d448`, with PSG-4). Published in merge pass 2 (`95637d4`, 12 November 2026). |
| PSG-4 | Closed, Session 12, 11 November 2026 (commit `a79d448`, with PSG-3; the route-manifest addendum is commit `73f1941`). Published in merge pass 2 (`95637d4`, 12 November 2026). |
| PSG-5 | Closed, Session 13, 11 November 2026 (commit `5673a47`). Published in merge pass 2 (`95637d4`, 12 November 2026). |
| WIZ-3 | Closed, Session 14, 11 November 2026 (commit `c565c4f`). Published in merge pass 2 (`95637d4`, 12 November 2026). |
| WIZ-4 | Closed, Session 13, 11 November 2026 (commit `654bdd9`). Published in merge pass 2 (`95637d4`, 12 November 2026). |
| DEF-2 | Closed 11 November 2026 (Session 11, one case left recorded), the remainder closed Session 12 (commit `eca5893`), and the three editable P1s closed in the cal-editable fix pass after the merge pass — the calibration stands at 6/6. Published in merge pass 2 (`95637d4`, 12 November 2026). |
| DEF-6 | Closed, Session 14, 11 November 2026 (commit `c7cb444`). Published in merge pass 2 (`95637d4`, 12 November 2026). |
| DEF-9 | Closed, Session 12, 11 November 2026 (commit `14072f2`). Published in merge pass 2 (`95637d4`, 12 November 2026). |
| DEF-13 | Closed, Session 14, 11 November 2026 (commit `d1eda77`; the session's map regeneration is commit `647d998`). Published in merge pass 2 (`95637d4`, 12 November 2026). |

## Retired 15 November 2026 — held specs ruled Retire (recommendations accepted)

Each item below was ruled Retire on the Decisions Dashboard — Nicholas accepted every recommendation of the held-specs evidence pass on 15 November 2026 (104 Retire, 55 Keep, 0 waiting) — and its full text left the open queue in this pass. The full text of every item is in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md` in the working folder (outside this repo — the pre-commit guard refuses a full queue copy inside it) and in git at `9481476`, the head this pass branched from. Nothing was built by retiring them: most were already built and published, and the rest are closed as records. The 55 items ruled Keep stay in the open queue, each carrying its ruling line. Ten of the items below (WELCOME-EMAIL, REPORTS-7OCT, GOALS-PROGRESS-WITH-GOALS, VOL-SIGNUPS, MERGE-KEEP-PASSWORD, SEPT-3, CONNECT-NEW-SUPPORTER, GOALS-DAY, PH-2, SPILL-CARD-BLUE) already stood in this section as one-line rows from the 11 November 2026 reduction; their rows here record this ruling, on the precedent of SWP-37 to SWP-53, which stand in two tables in this section.

| Item | Evidence |
|---|---|
| MAIL-CENTER | Retired by his ruling of 15 November 2026 — recommendation accepted. Already built and published in merge pass 2. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| MAIL-KIND-REGISTRY | Retired by his ruling of 15 November 2026 — recommendation accepted. Already built and published in merge pass 3. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| CONNECT-EMAIL-COPY | Retired by his ruling of 15 November 2026 — recommendation accepted. Built and published in merge pass 2 per the item and the coordinator's pass 2 record; no open scope stated. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| WELCOME-EMAIL | Retired by his ruling of 15 November 2026 — recommendation accepted. Coverage-table record of the 24-25 Oct 2026 rounds per the coordinator instruction; no specific open residue found in the row text. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| C-5 | Retired by his ruling of 15 November 2026 — recommendation accepted. Already built and published in merge pass 3. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| C-6 | Retired by his ruling of 15 November 2026 — recommendation accepted. Already built and published in merge pass 3. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| EVENT-END-CANCEL | Retired by his ruling of 15 November 2026 — recommendation accepted. Built and published in pass 5 per the coordinator's verified facts, despite the item text's older unpublished note. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| PUBLIC-SCHEDULE-EXCEPTIONS | Retired by his ruling of 15 November 2026 — recommendation accepted. Settled by 5adf2d2 and suite_public 305/0; the two past November cancellations were never entered, which is data entry, not this build. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| PUBLIC-EVENT-TIME-INSTANTS | Retired by his ruling of 15 November 2026 — recommendation accepted. Converter work built with PUBLIC-SCHEDULE-EXCEPTIONS in 5adf2d2 and closed on evidence 11 Nov 2026. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| EVENTS-FILE-NEWTYPE | Retired by his ruling of 15 November 2026 — recommendation accepted. Built 11 Nov 2026 in both halves, suite 129/0, with nothing left in the item. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| EVENTS-FILE-HLCAP | Retired by his ruling of 15 November 2026 — recommendation accepted. Built 11 Nov 2026, suite 123/0, with nothing left in the item. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| EVENTS-REVIEW-WORDS | Retired by his ruling of 15 November 2026 — recommendation accepted. Built 11 Nov 2026, suite 116/0, with nothing left in the item. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| EVENT-CARD-SETTINGS-GEAR | Retired by his ruling of 15 November 2026 — recommendation accepted. Gear and filter pop-ups are on main via 6db1a3e; no open scope is stated beyond that build. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| BC-09 | Retired by his ruling of 15 November 2026 — recommendation accepted. Judged as a build spec, the tracker records it Complete; only the map byte-identity line is unevidenced, which is verification, not build. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| BC-12 | Retired by his ruling of 15 November 2026 — recommendation accepted. All adventure builds are on main; the remaining 12.15 verification table is verification, not build, and 12.16 corrections appear reflected in the catalog. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| BC-01 | Retired by his ruling of 15 November 2026 — recommendation accepted. Staging step completed and integrated on main; judged as a build spec it is done. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| BC-02 | Retired by his ruling of 15 November 2026 — recommendation accepted. Staging step verified and its output is integrated on main; judged as a build spec it is done. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| BC-03 | Retired by his ruling of 15 November 2026 — recommendation accepted. Built in staging and integrated on main; judged as a build spec it is done. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| BC-04 | Retired by his ruling of 15 November 2026 — recommendation accepted. Built in staging with a green suite and integrated on main; judged as a build spec it is done. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| BC-05 | Retired by his ruling of 15 November 2026 — recommendation accepted. Staging step built and extended by AM8-4, integrated on main; judged as a build spec it is done. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| BC-06 | Retired by his ruling of 15 November 2026 — recommendation accepted. Built in staging with a green suite and integrated on main; judged as a build spec it is done. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| SITE-3 | Retired by his ruling of 15 November 2026 — recommendation accepted. Already built and closed in Session 15. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| Q36 | Retired by his ruling of 15 November 2026 — recommendation accepted. Already built and closed in Session 16. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| ADMIN-A1 | Retired by his ruling of 15 November 2026 — recommendation accepted. Mapping and the decided Step 5 changes are built on live main; the Download History defect is owned by ADMIN-A6, not this item. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| ADMIN-A3 | Retired by his ruling of 15 November 2026 — recommendation accepted. Built and on live main; its only leftover was ADMIN-CLARITY-AFTER lines 1-3, a separate item. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| ADMIN-A4 | Retired by his ruling of 15 November 2026 — recommendation accepted. Settled by the Admin flatten pass of 12 Nov 2026 (admin-flatten-all, live in pass 3), which replaced catch-all folds with named groups. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| ADMIN-A6 | Retired by his ruling of 15 November 2026 — recommendation accepted. Settled by the Admin flatten pass and Mail Center build, live in passes 2-3: Email and Pending Invites are one Mail feature and Admin categories are flattened. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| CONNECT-FIND-BY-TASK | Retired by his ruling of 15 November 2026 — recommendation accepted. The listed panel candidates were integrated and released under ADMIN-A6 on main, which was the item's stated open step. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| CONNECT-NOTIFICATION-SETTINGS | Retired by his ruling of 15 November 2026 — recommendation accepted. All five parts are committed on main; switching alerts on and entering the director address are live activation, not build scope. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| REPORTS-7OCT | Retired by his ruling of 15 November 2026 — recommendation accepted. Coverage-table record of the 24-25 Oct 2026 rounds per the coordinator instruction; no specific open residue found in the row text. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| ENG-EMAIL-CHECK | Retired by his ruling of 15 November 2026 — recommendation accepted. Already built and published in merge pass 3. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| DEF-A607 | Retired by his ruling of 15 November 2026 — recommendation accepted. Already built, merged and closed at the 11 November merge pass. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| DEF-8 | Retired by his ruling of 15 November 2026 — recommendation accepted. Worked row by row in Session 11: one fixed, rest closed on evidence or moot; N-9/N-10 stand as recorded non-defects. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| TRAINING-GATE | Retired by his ruling of 15 November 2026 — recommendation accepted. Already built and published in merge pass 5. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| Q5 | Retired by his ruling of 15 November 2026 — recommendation accepted. Duplicated by another item: absorbed by BLK-PAY, so this row carries no separate build. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| Q6 | Retired by his ruling of 15 November 2026 — recommendation accepted. Duplicated by other items: absorbed by BLK-PAY, with the pinned strip carried to Q37. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| HIRING-DEFAULT-OWNER | Retired by his ruling of 15 November 2026 — recommendation accepted. Built, proved in suite_forms, and on live main; existing answers are unchanged by design. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| CONNECT-HIRING-PROCESSES-20261105 | Retired by his ruling of 15 November 2026 — recommendation accepted. Readable hiring build is on main and was published 6 Nov; cycle activation and real assignments are owner actions, not build scope. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| CONNECT-HIRING-LIFECYCLE-20261105 | Retired by his ruling of 15 November 2026 — recommendation accepted. Lifecycle build is on main and covered by the 6 Nov hiring publish; configuration and real sends remain owner actions. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| GOALS-PROGRESS-WITH-GOALS | Retired by his ruling of 15 November 2026 — recommendation accepted. Coverage-table record of the 24-25 Oct 2026 rounds per the coordinator instruction; no specific open residue found in the row text. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| VOL-SIGNUPS | Retired by his ruling of 15 November 2026 — recommendation accepted. Coverage-table record of the 24-25 Oct 2026 rounds per the coordinator instruction; no specific open residue found in the row text. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| MERGE-KEEP-PASSWORD | Retired by his ruling of 15 November 2026 — recommendation accepted. Coverage-table record of the 24-25 Oct 2026 rounds per the coordinator instruction; no specific open residue found in the row text. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| SEPT-3 | Retired by his ruling of 15 November 2026 — recommendation accepted. Coverage-table record of the 24-25 Oct 2026 rounds per the coordinator instruction; no specific open residue found in the row text. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| CONNECT-NEW-SUPPORTER | Retired by his ruling of 15 November 2026 — recommendation accepted. Coverage-table record of the 24-25 Oct 2026 rounds per the coordinator instruction; no specific open residue found in the row text. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| GOALS-DAY | Retired by his ruling of 15 November 2026 — recommendation accepted. Coverage-table record of the 24-25 Oct 2026 rounds per the coordinator instruction; no specific open residue found in the row text. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| ALUMNI-IMPORT | Retired by his ruling of 15 November 2026 — recommendation accepted. Built and published in pass 3, and verified live by the coordinator; nothing in the item remains unbuilt. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| PUBLIC-EXPORT | Retired by his ruling of 15 November 2026 — recommendation accepted. Signed door and named-field export are built and on live main; the later publishing contract extension is PLAT-C1, a separate item. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| PLAT-C4 | Retired by his ruling of 15 November 2026 — recommendation accepted. All four builds in the item are written and on live main, with before/after figures and no still-open line. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| XSEC-2 | Retired by his ruling of 15 November 2026 — recommendation accepted. On live main and consistent with the standing rule that source maps stay off the CDN by design. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| XSEC-3 | Retired by his ruling of 15 November 2026 — recommendation accepted. The one gap the review found is fixed and on live main; the item records no still-open work. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| SIGNIN-DOOR-SENTENCE-CASE | Retired by his ruling of 15 November 2026 — recommendation accepted. The two word sets and per-door pick are on live main, and the browser check passed 70/0 in Session 10. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| CONNECT-PUBLIC-DELIVERY-P1 | Retired by his ruling of 15 November 2026 — recommendation accepted. Delivery slice is built and published on main; no open scope is stated in the item. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| SIGNIN-ACTIVITY-DETAIL | Retired by his ruling of 15 November 2026 — recommendation accepted. Built and published 3 Nov; the remaining signed-in live verification is carried by SPILL-COMPANION-LIVE-VERIFY, kept separately. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| PH-2 | Retired by his ruling of 15 November 2026 — recommendation accepted. Coverage-table record of the 24-25 Oct 2026 rounds per the coordinator instruction; no specific open residue found in the row text. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| SPILL-CARD-BLUE | Retired by his ruling of 15 November 2026 — recommendation accepted. Coverage-table record of the 24-25 Oct 2026 rounds per the coordinator instruction; no specific open residue found in the row text. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| C-15 | Retired by his ruling of 15 November 2026 — recommendation accepted. Already built and published in merge pass 3. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| SEC-FIXES | Retired by his ruling of 15 November 2026 — recommendation accepted. Already built and published in merge pass 3. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| OPEN-REDIRECT-CHECK | Retired by his ruling of 15 November 2026 — recommendation accepted. Already checked, proven and published in merge pass 3. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| CAPTCHA-GATE | Retired by his ruling of 15 November 2026 — recommendation accepted. Built, merged in pass 3, and published; the gate is on main, which is live. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| LH-6 | Retired by his ruling of 15 November 2026 — recommendation accepted. Built, on main, and verified live as enforced; the item is complete. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| CONNECT-SAFETY-EXIT | Retired by his ruling of 15 November 2026 — recommendation accepted. Built and published in merge pass 2 per the item and the coordinator's pass 2 record; no open scope stated. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| PASSKEYS | Retired by his ruling of 15 November 2026 — recommendation accepted. Native passkeys are built and live in pass 4; the Auth0 text in the item is superseded and must not be built from. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| BLK-FIND | Retired by his ruling of 15 November 2026 — recommendation accepted. Every row is built, closed on evidence, or ruled on individually below; no undisposed work remains in the block. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| EXPLORE-X-SHARED-RESOURCE-IDS | Retired by his ruling of 15 November 2026 — recommendation accepted. Shared-identifier contract fields are on main and live in substance per the coordinator; no open build scope remains. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| O36 | Retired by his ruling of 15 November 2026 — recommendation accepted. Not settleable from the surviving record; the queue left it for Nicholas to re-state or retire, and no spec survives to build. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| O46-O48 | Retired by his ruling of 15 November 2026 — recommendation accepted. Not settleable from the surviving record; left for Nicholas to re-state or retire, with no surviving spec to build. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| B1-B5 | Retired by his ruling of 15 November 2026 — recommendation accepted. Not settleable from the surviving record; left for Nicholas to re-state or retire, with no surviving spec to build. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| CON-1 | Retired by his ruling of 15 November 2026 — recommendation accepted. Closed by the recorded live-store fix on 12 November 2026. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| CON-2 | Retired by his ruling of 15 November 2026 — recommendation accepted. Closed by the recorded live-store corrections on 12 November 2026. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| CON-3 | Retired by his ruling of 15 November 2026 — recommendation accepted. Already built in Session 13 and on main. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| CON-4 | Retired by his ruling of 15 November 2026 — recommendation accepted. Already built in Session 13 and on main. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| CON-5 | Retired by his ruling of 15 November 2026 — recommendation accepted. The last live step — resetting the orphaned saved value in the live text store — was completed on live Connect on 14 November 2026; nothing remains. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| CON-6 | Retired by his ruling of 15 November 2026 — recommendation accepted. Closed on evidence as already built; the code check on main confirms styleMapsOnly is present. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| CON-7 | Retired by his ruling of 15 November 2026 — recommendation accepted. Closed and settled by his recorded ruling of 11 November 2026. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| CON-8 | Retired by his ruling of 15 November 2026 — recommendation accepted. Closed and settled by his recorded ruling of 11 November 2026. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| CON-9 | Retired by his ruling of 15 November 2026 — recommendation accepted. Already built in Session 13 and on main. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| CON-10 | Retired by his ruling of 15 November 2026 — recommendation accepted. Settled by his ruling and removed from the registry in Session 13. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| Q15 | Retired by his ruling of 15 November 2026 — recommendation accepted. Duplicated by another item: absorbed by BLK-EDIT, so this row carries no separate build. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| BK-SHEET | Retired by his ruling of 15 November 2026 — recommendation accepted. Built, merged in pass 3, and published; the code is on main, which is live. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| CH-7 | Retired by his ruling of 15 November 2026 — recommendation accepted. The reopened plain-language build is on main and published; only signed-in real-person verification remains, which is not a build spec. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| AD2-4 | Retired by his ruling of 15 November 2026 — recommendation accepted. The sentence is gone from the code on main; the remaining live-override read is a check, not a build. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| CONNECT-BUTTON-TEXT | Retired by his ruling of 15 November 2026 — recommendation accepted. Item itself records closure on evidence: the 17px change exists only in an isolated candidate, with nothing to restore in the shipped tree. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| H1-H4 | Retired by his ruling of 15 November 2026 — recommendation accepted. Not settleable from the surviving record, in the queue's own words, for Nicholas to re-state or retire. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| O52 | Retired by his ruling of 15 November 2026 — recommendation accepted. Not settleable from the surviving record; left for Nicholas to re-state or retire, with no surviving spec to build. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| O53 | Retired by his ruling of 15 November 2026 — recommendation accepted. Not settleable from the surviving record; left for Nicholas to re-state or retire, with no surviving spec to build. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| C-12 | Retired by his ruling of 15 November 2026 — recommendation accepted. Already built and published in merge pass 3. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| C-9 | Retired by his ruling of 15 November 2026 — recommendation accepted. Already built and published in merge pass 3. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| BLK-PAY | Retired by his ruling of 15 November 2026 — recommendation accepted. Its only defined part, O15, is built and published; O16-O22 and Q5/Q6 are recorded as having no definition beyond their names, so nothing settleable remains. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| BLK-ANN | Retired by his ruling of 15 November 2026 — recommendation accepted. Closed on evidence in Session 13B; all three parts are accounted for and on main. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| SWP-17 | Retired by his ruling of 15 November 2026 — recommendation accepted. Closed on evidence in Session 17 and the Accept (drift reports none) is recorded as met. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| SWP-22 | Retired by his ruling of 15 November 2026 — recommendation accepted. Built and on main; the case now fails on a deliberate break as required. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| SWP-23 | Retired by his ruling of 15 November 2026 — recommendation accepted. Closed on evidence; the Accept (gate reports both) was demonstrated, so no separate case is owed. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| SWP-26 | Retired by his ruling of 15 November 2026 — recommendation accepted. Built and on main; what remains is a recorded decision about failing verdicts, not a build. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| SWP-28 | Retired by his ruling of 15 November 2026 — recommendation accepted. Built and on main; a browser gate walking the new states is follow-on work, not this item. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| SWP-30 | Retired by his ruling of 15 November 2026 — recommendation accepted. Built and on main; the Accept was proven in a worktree without the CSV. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| SWP-31 | Retired by his ruling of 15 November 2026 — recommendation accepted. Built and on main by configuration and import shape, as the item itself records. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| AM11-15 | Retired by his ruling of 15 November 2026 — recommendation accepted. Not a Connect build spec: the buildable local side is complete and the remainder is Nicholas's own account step, not settleable as a build. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| ESBUILD-025 | Retired by his ruling of 15 November 2026 — recommendation accepted. Upgrade is on live main at 0.25.12, above the 0.25.0 floor in the item's Accept line. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| PROJECT-DASHBOARD | Retired by his ruling of 15 November 2026 — recommendation accepted. Built, merged and published in pass 2; the board's switches staying off by default is activation, not open build scope. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| A507 | Retired by his ruling of 15 November 2026 — recommendation accepted. Pure duplicate of O55, which is kept; this second statement carries no separate work. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| O6 | Retired by his ruling of 15 November 2026 — recommendation accepted. Not settleable from the surviving record; the settleable half was already built and the rest survives nowhere. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| O75 | Retired by his ruling of 15 November 2026 — recommendation accepted. Answered in part and not buildable as stated: if a distinct exercise was meant, its text does not survive, per Session 17. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| A191 | Retired by his ruling of 15 November 2026 — recommendation accepted. Not a build spec: no code in the Connect tree can change a GitHub-side app tier; it stands only as an external-admin note. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |
| SWP-36 | Retired by his ruling of 15 November 2026 — recommendation accepted. Closed as superseded on main; prairie was deregistered the day it was registered. Full item verbatim in `Admin/_archive/QUEUE-before-specs-rulings-2026-11-15.md`; also in git at `9481476`. |

## Retired by his ruling of 11 November 2026 — Session 13

The full text of the entry below is in git at `654bdd9` and in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`.

| Item | Evidence |
|---|---|
| SK3OCT-5 | Retired by his ruling of 11 Nov 2026 — the read-only study of CSS cascade layers will not be written, and no study file is owed. The entry waited on SK3OCT-3; SK3OCT-3's own status is unchanged. |

## Closed by his ruling of 16 October 2026 — retired 11 November 2026 (Session 11)

The seventeen held new checks, SWP-37 to SWP-53, sat in the open queue with their closure already recorded inside each entry — his answer on the cleared waiting list was “Close them all”. Session 11 moved them here; nothing was built, and no check was registered. The full text of every item is in git at 632d200, the commit before this retirement. Their acceptance criteria are preserved verbatim in the criteria block below, like the other retired items.

| Item | Evidence |
|---|---|
| SWP-37 | Closed by his ruling of 16 Oct 2026 — “Close them all” (the held new checks, SWP-37 to SWP-53; the waiting list, cleared). Subject: Leaks gate not registered (GATE-LEAKS). |
| SWP-38 | Closed by his ruling of 16 Oct 2026 — “Close them all” (the held new checks, SWP-37 to SWP-53; the waiting list, cleared). Subject: Canary check not registered (GATE-CANARY). |
| SWP-39 | Closed by his ruling of 16 Oct 2026 — “Close them all” (the held new checks, SWP-37 to SWP-53; the waiting list, cleared). Subject: root_honoured check (GATE-ROOT-HONOURED). |
| SWP-40 | Closed by his ruling of 16 Oct 2026 — “Close them all” (the held new checks, SWP-37 to SWP-53; the waiting list, cleared). Subject: back_after_signout check (GATE-BACK-AFTER-SIGNOUT). |
| SWP-41 | Closed by his ruling of 16 Oct 2026 — “Close them all” (the held new checks, SWP-37 to SWP-53; the waiting list, cleared). Subject: concurrency check (GATE-CONCURRENCY). |
| SWP-42 | Closed by his ruling of 16 Oct 2026 — “Close them all” (the held new checks, SWP-37 to SWP-53; the waiting list, cleared). Subject: edges_text and edges_double checks (GATE-EDGES). |
| SWP-43 | Closed by his ruling of 16 Oct 2026 — “Close them all” (the held new checks, SWP-37 to SWP-53; the waiting list, cleared). Subject: perf_routes and perf_linearity checks (GATE-PERF). |
| SWP-44 | Closed by his ruling of 16 Oct 2026 — “Close them all” (the held new checks, SWP-37 to SWP-53; the waiting list, cleared). Subject: tools_wired, docs_figures and cal_publish rows (GATE-TOOLS-DOCS). |
| SWP-45 | Closed by his ruling of 16 Oct 2026 — “Close them all” (the held new checks, SWP-37 to SWP-53; the waiting list, cleared). Subject: api_headers and CSP check (GATE-API-HEADERS). |
| SWP-46 | Closed by his ruling of 16 Oct 2026 — “Close them all” (the held new checks, SWP-37 to SWP-53; the waiting list, cleared). Subject: Containment sweep never became a gate (INT-364). |
| SWP-47 | Closed by his ruling of 16 Oct 2026 — “Close them all” (the held new checks, SWP-37 to SWP-53; the waiting list, cleared). Subject: Map check blind to size and line drift (INT-366). |
| SWP-48 | Closed by his ruling of 16 Oct 2026 — “Close them all” (the held new checks, SWP-37 to SWP-53; the waiting list, cleared). Subject: Dialog scroll check not a gate (INT-374). |
| SWP-49 | Closed by his ruling of 16 Oct 2026 — “Close them all” (the held new checks, SWP-37 to SWP-53; the waiting list, cleared). Subject: Mock STORES vs SITE_STORES twin check (INT-382). |
| SWP-50 | Closed by his ruling of 16 Oct 2026 — “Close them all” (the held new checks, SWP-37 to SWP-53; the waiting list, cleared). Subject: No Home regression guard (HOME-REGRESSION). |
| SWP-51 | Closed by his ruling of 16 Oct 2026 — “Close them all” (the held new checks, SWP-37 to SWP-53; the waiting list, cleared). Subject: No gate checks migration names; rollbacks exist only for 011 and 016 (DEP-11). |
| SWP-52 | Closed by his ruling of 16 Oct 2026 — “Close them all” (the held new checks, SWP-37 to SWP-53; the waiting list, cleared). Subject: Notice merge has no probe proving it (C5-2 notice merge probe). |
| SWP-53 | Closed by his ruling of 16 Oct 2026 — “Close them all” (the held new checks, SWP-37 to SWP-53; the waiting list, cleared). Subject: No canary or uptime check (B-05 canary / health line). |
## Retired 11 August 2026 — the eleven "BUILT NOT DEPLOYED" rows

**They are deployed.** Proved two ways on 11 August 2026:

1. `git rev-list --left-right --count origin/main...HEAD` returns `0 0`, and `origin/main` and
   `HEAD` are both `430be99`. The working tree carries only two superseded handoff documents and
   one untracked file — **no source file is modified**.
2. The code itself carries the work: `Business Development` ×11 with `Business & Operations` ×0 ·
   Baloo in the stylesheet ×5 · flecks ×22 · `redirectRoute` ×20 · admin search ×14 ·
   `Add a person` ×1 · `legal.json` ×44 · geo lookup in `api.mjs` ×23.

| Row | Now |
|---|---|
| Q30 · Business Development rename | LIVE |
| Q31 · design-system foundation | LIVE |
| Q32 · ampersand fix | LIVE |
| Q33 · editability by design | LIVE |
| Q34 · texture system | LIVE |
| Q35 parts 1+2 · admin workbench | LIVE (Q35-3 polish stays open) |
| SIGNIN-1 · sign-in log with real location | LIVE — geo is server-side in `api.mjs` |
| PEOPLE-1 · one front door for people | LIVE |
| ROUTER-1 · `redirectRoute()` | LIVE |
| ADMIN-FIX-1 · review blocker and majors | LIVE |
| Q20 · what the browser can see | LIVE except MINIFY, which is a ruling |

## Retired earlier, kept for the reason

| Item | Why |
|---|---|
| Q8 · Q18 · Q19 · Q20 · Q22 audit halves | Absorbed by the audit rig, A0 |
| Q9 · colour, tokens, the parity gate | 2 Aug — A077/A078 → Q31, A079 → Q33, A080 → Q15 |
| `START-HERE.md` and the `docs/` master prompts | Replaced by `RUN.md`, 2 Aug |
| The backend replacement master prompt | Done. Apps Script, `/exec` and GitHub Pages are gone |
| Calendar subscription feed | A calendar app cannot sign in, so the address would be a password-free link |
| Recording attendance after an event | Not this round |
| In-house sign-ups | Sign-ups stay on outside forms |
| The events countdown | It read backwards |
| An org-wide lead peer facilitator | **The role does not exist.** Corrected 11 Aug |

## Retired documents — fold and delete

| Document | Why |
|---|---|
| `STARTHERENEXTSESSION_7.md` | Superseded by handoff 8, then by this rebuild |
| `START-HERE-NEXT-SESSION.md` | Same |

**`AUDIT.md` and `AUDIT-CHECKS.md` are NOT retired.** They read like an orphan — `RUN.md`,
`CLAUDE.md` and `BUILD-STATE.md` reference them zero times, which is what A608 records. But
`QUEUE.md`'s own QA entry names `AUDIT.md` as its master prompt and `AUDIT-CHECKS.md` as the A5
spec, **three of its nine phases have landed since 31 July, and one of its edits is verifiable in
shipped source.** It is live and being executed; only its bookkeeping is half-done. **That, and
not the document, is A608.** Its open content is Priority 9 and PUB-1.

## The four 3-August documents — **fold before deleting, and it is now folded**

`OUTSTANDING-20260803.md` · `QUEUE-VERIFIED-20260803.md` · `BUILT-STATE-VERIFIED-20260804.md` ·
`SESSION-SUMMARY-20260803.md`

**These nearly went out with ten items folded in. They carry 77.** A reader pass on 11 August
found the difference; the payroll block, the announcements block, the Resource Finder's remaining
half, the route-list disagreement and backup-and-restore all come from here and exist in no other
document. **They are folded now — Priority 5b and Priority 8b are them.** Delete them after
somebody checks that against the blocks above.

**Four numbering systems over one queue**, which is why the fold was hard and why the count looked
smaller than it was: `OUTSTANDING` uses O1–O77, `QUEUE-VERIFIED` uses V1–V42, `BUILT-STATE` uses
the overnight prompt's phase letters, and under all three sit the Q-numbers and the A-series.
**Many rows are the same work three times** — O33 = V16, O34 = V17 = Phase 6 F5, O8 = Q18's
"Continue" = A607's neighbour. **Dedupe on the work, never on the id.**

**Precedence the documents state themselves:** `QUEUE-VERIFIED` supersedes `OUTSTANDING` §4–§6 —
*"Where the two disagree, this one wins — it read the code."* It closed 30 of `OUTSTANDING`'s rows
the same day, including the destructive-controls block, the token work and the contrast check.

**This closes A608.**

---

## Acceptance criteria of retired baseline items — pointers, by his ruling of 11 November 2026

**Pointer-only retirement, his ruling of 11 November 2026 (Session 13).** The sixty items below are complete and retired; each one's status and evidence stand in the reduction table above. Until this ruling, their acceptance criteria were preserved verbatim in this block so the integrity guard could prove nothing was lost. Under the ruling, each item is a pointer: the criteria — and the full item — live in the archive copy named in every row, and nothing was deleted to make this block shorter. `tools/queue_integrity.py` was rebaselined in the same commit, by its own documented procedure for a deliberate rewrite, and `--strict` passes against the re-struck baseline; the guard still watches every item that remains in this file.

| Item | Criteria in the archive copy | Pointer |
|---|---|---|
| CONF-1 | 6 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| CONF-2 | 3 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| CONF-3 | 3 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| CONF-4 | 4 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| CONF-5 | 2 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| CONF-6 | 4 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| CONF-7 | 4 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| CONF-8 | 3 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| CONF-9 | 3 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| CONF-10 | 4 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| CONF-11 | 5 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| CONF-12 | 4 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| CONF-13 | 6 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| CONF-14 | 3 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| CONF-15 | 5 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| CONF-16 | 4 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| CONF-17 | 5 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| CONF-18 | 4 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| CONF-19 | 2 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| CONF-20 | 5 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| CONF-21 | 7 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| CONF-22 | 4 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| CONF-23 | 8 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| CONF-24 | 2 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| CONF-25 | 2 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| CONF-26 | 3 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| CONF-27 | 2 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| CONF-28 | 2 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| CONF-29 | 2 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| CONF-30 | 2 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| EV-10 | 7 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| EV-11 | 4 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| EV-13 | 4 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| EV-14 | 3 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| WIZ-1 | 6 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| WIZ-2 | 5 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| DEF-1 | 4 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| DEF-7 | 3 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| DEF-11 | 3 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| DEF-15 | 3 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| SITE-2 | 4 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| Q40 | 3 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| OWED-13 | 3 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| SWP-37 | 1 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| SWP-38 | 1 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| SWP-39 | 1 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| SWP-40 | 1 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| SWP-41 | 1 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| SWP-42 | 1 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| SWP-43 | 1 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| SWP-44 | 1 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| SWP-45 | 1 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| SWP-46 | 1 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| SWP-47 | 1 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| SWP-48 | 1 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| SWP-49 | 1 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| SWP-50 | 1 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| SWP-51 | 1 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| SWP-52 | 1 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |
| SWP-53 | 1 | Full item and criteria verbatim in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md`; also in git at `48bcc07`. |

# PRIORITY 12 · THE APPLE-DESIGN PORT

**The plan is `docs/APPLE-DESIGN-PORT-PLAN-20260908.md`; the rulings are in `docs/DECISIONS.md`
under 2026-09-10, 2026-09-11 and 2026-09-12. Stage 0 landed 10 September 2026 and was published to
`main` at `ac3b8fa` on 12 September. Build order:
0 → 1 → 2 → 3 · 4 and 7 any time · 5 then 6 · 8 struck.** One item per stage, added as the stage
before it lands.

---

## SK3OCT-4 · Browser checks: one saved sign-in, and the role inventory from ariaSnapshot

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**Sweep, 5 Oct 2026 (addendum 9, Part B, Batch 7 — build, deploy and documents):** Saved sign-in and ariaSnapshot · *NOT BUILT* · still owed: One saved sign-in per role; ariaSnapshot comparison. The sweep's evidence: No storageState or ariaSnapshot use in ops/ or gates/ (grep empty).

### Starts after
The newsletters/announcements session of 3 Oct 2026 has a write-back pending that replaces `repo/assets/css/intranet.css`, `repo/assets/js/app.js`, `ops/check.mjs` and `ops/suite_matrix.mjs`. Start only once that work is committed (`git log` shows it, `_xfer/newsletters-writeback.tgz` is applied), and re-read every file below from HEAD before editing.

### Why
Nicholas chose on 3 Oct 2026 to adopt these two Playwright features before considering a move to its test runner.

### Build
1. **Saved sign-in.** Where a check signs in to the Mock, sign in once per role, save `context.storageState()` to a
   file under `_run/` (never committed; add it to `.gitignore`), and start each later context from it.
2. **Role inventory.** Where a check walks the DOM by hand to list controls and their names, compare its output with
   `locator.ariaSnapshot()` on the same page. Replace the walker only where the two agree, and record any difference.

### Accept
- Each changed check reports the same findings, by count and by text, before and after, on the same tree.
- One planted break per changed check still fails it.
- `git status` shows no saved sign-in file.

### Files
`ops/check.mjs` and the `ops/suite_*.mjs` files that sign in or walk the DOM — find them by grep.

### Lane
CAREFUL

---

## SK3OCT-6 · Clean up the CSS and JavaScript the linters flag, toward a modular codebase

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**Sweep, 5 Oct 2026 (addendum 9, Part B, Batch 7 — build, deploy and documents):** Linter cleanup toward modular code · *NOT BUILT* · still owed: Whole item. The sweep's evidence: Depends on SK3OCT-3 and -5, neither done; no commits per stylesheet.

### Why
Nicholas ruled on 3 Oct 2026: no linter becomes a check that blocks a change he wants to make. Linter findings go
to this queue to be resolved. Real bugs first (SK3OCT-3), then cleanup. His stated eventual goal is a more modular
codebase.

### Starts after
SK3OCT-3 and SK3OCT-5 are committed.

### Build
1. Run stylelint (`stylelint-config-recommended`) and ESLint (recommended rules, `sourceType: "script"`) from a
   scratch folder in the container, never installed in the repo. The 3 Oct 2026 counts were 850 CSS (694 of them
   `no-descending-specificity`) and 154 JavaScript.
2. Read every finding of the high-yield rules first — `function-calc-no-unspaced-operator`, `no-duplicate-selectors`,
   `no-undef`, `no-unused-vars` — and fix each real one. A finding that is not a defect gets a one-line reason in the
   run notes, not a disable comment.
3. Work one stylesheet or one page file per commit. Where a fix shows a rule or function belongs to one page or
   component, note it as a candidate for its own file; do not move code in this item.
4. Report the counts per rule before and after. They are a report, never a gate.

### Accept
- Every changed file's page was opened at 390px and 1280px and looked at; `npm run check` stdout read.
- The run notes list the modular-split candidates found, by file and rule.
- Nothing added to `package.json`, `ops/check.mjs` or `.githooks/`.

### Files
`repo/assets/css/*.css` · `repo/assets/js/**/*.js`

### Lane
CAREFUL — large: 14,851 lines of CSS and a 44,694-line `app.js`.


---

## NL3OCT-3 · Run the long browser suite over the 3 October rounds

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**His ruling, 16 Oct 2026 (the waiting list, cleared):** "Not now". Held.

### Why
Three rounds shipped on 3 Oct 2026 with `node ops/check.mjs` green apart from the two failures that happen only in the container, but
without the long suite: the newsletter pages and pop-ups, `pageHead()`'s note slot (12 pages), the `.tab-head` heading
(Home, Links, Events, Weekly, Privacy Notice admin), the Admin and My Account bands, and the Home pencil for
Announcements & Newsletters. Gates whose selectors read those screens may now be stale.

### Build
1. Only when Nicholas asks, run `ux3`, `rules`, `editable`, `integrity`, `roundtrip` and `skeleton`.
2. Fix any selector a rebuilt screen moved, from the sentence the check defends — never by loosening a threshold.

### Accept
- Each gate prints its verdict; every finding is either fixed or carries a written ruling.

### Files
`gates/*.mjs` as named by the findings.

### Lane
CAREFUL

---

# WHO'S THAT BADGER? AND THE SHARED REWARDS — 3 October 2026

**Nicholas's five briefs of 3 October 2026, one project.** The People quiz (round 1), the game round
(round 2), "Who's That Badger?" (round 3) and the connected rewards system (round 4). His rulings are
in `netlify/actions/peoplequiz.mjs`'s and `netlify/lib/rewards.mjs`'s headers. **The tracker below is
the index.** Status is one of **Not started · In progress · Blocked · Complete**. An item is Complete only
when its behaviour AND its appearance were verified, and the row says what changed and how it was
verified. A dependency or an open decision is written beside the item it holds up.

| ID | Item | Status |
|---|---|---|
| WTB-1 | Quiz button left of Filter on People; opens and closes the game | Complete — round 1, browser-probed |
| WTB-2 | Text-to-face and face-to-text questions, one or many answers, labels "Easy · Name" etc. | Complete — round 1 |
| WTB-3 | Scoring rule, partial credit, two copies held equal by `ops/suite_peoplequiz.mjs` | Complete — suite |
| WTB-4 | All-time and semester leaderboards; recognition list; full leaderboard page `#/quiz` | Complete — round 1 |
| WTB-5 | Weekly pop-up, own switch; face opt-out in My Account | Complete — round 1 (first login of the WEEK: WTB-13) |
| WTB-6 | Game layout: one question, compact chips, details behind icons, settings menu | Complete — round 2 |
| WTB-7 | Question types (names, directorates, roles, SPILL, biography, class year, major), format, difficulty, sound, animation, reduced effects | **Extended by AM8-3 (templates and distractor rules audited) and AM8-1 (each format choosable directly) — amendment 8, 5 Oct 2026; open.** Complete — round 2 |
| WTB-8 | Bonus questions, "Who am I?" clue questions | Complete — round 2 |
| WTB-9 | Sabotage on by default; no target with 0 points or under half the sender's; 3 a week per target; sender named | Complete — round 2, suite |
| WTB-10 | Rename to "Who's That Badger?" everywhere a member reads it | Complete — dialog, button, page, tab title, account card, change-history labels, notice; probe |
| WTB-11 | Inventory: buy 1–5, total price, keep, use when chosen; "40 coins" / "Lasts 3 questions" labels | Complete — both halves, suite §8, probe ("Buy 2 · 80 coins") |
| WTB-12 | Stacking: bonuses add, 5× cap, own durations in completed questions, never use an item that cannot apply; "2.5× points · 3 questions left" indicator, expandable | Complete — suite §8 (2×, 3×, 5×, refused-and-kept), probe |
| WTB-13 | Power-ups: Badger Boost, Helping Paw, Brainy Badger, Streak Spark, Double Take, Name Tag, Directorate Detective, Second Chance, Badger Shield, Clear View, Squad Boost, Photo Fog, Word Scramble, Disguise Day, Upside-Down. No Time Out (his ruling) | Complete — suite §8–9; Streak Spark is server-scored and client-shown, not separately suite-cased |
| WTB-14 | Weekly modes: Mystery Badger, Treasure Trail (20-second timer, his ruling), Support Squad Relay; practice always on; weekly-mode leaderboard; category note before a mode starts | **Extended by AM8-1 and AM8-2 (weekly modes optional and featured, never forced; the choice holds; Mix It Up) — amendment 8, 5 Oct 2026; open.** Complete — suite §10 tests this week's mode only (the week decides which); probe shows the Relay card **Amendment 11, 5 Oct 2026:** presentation changed by AM11-6 — visual tiles with nested variants; every distinct mode stays directly discoverable. |
| WTB-15 | Recognition from first, unassisted, unsabotaged attempts; 3-try minimum for the top 10; attempts shown | Complete — suite §4, §8, §9 |
| WTB-16 | Weekly pop-up on the first sign-in of the Monday-start week, America/Chicago | Complete — pqMaybeAuto compares pqSeen with Chicago's Monday |
| WTB-17 | End-of-round recap of who was learned; coins for learning a new face, a session, weekly challenges | Complete — probe shows "New faces learned: 3" with names |
| RW-1 | One shared points total and one coin wallet, a reward ledger with sources, de-duplication and history; America/Chicago days and Monday weeks | Complete — suite §7, §11; history in My Account |
| RW-2 | Weekly shoutout bonus: 50 points, 25 coins, one Badger Boost; prompt; status line | Complete — suite §11 (repost and delete-repost pay nothing), probe |
| RW-3 | Goal rewards with caps: progress 10/5 (once per goal per week, 3 a week), completion 50/25 (once per goal, 2 a week); allowance shown | Complete — suite §11; allowance line in the update pop-up |
| RW-4 | Event rewards: details opened 5/2, sign-up link opened 10/5, once a day each, once per event and action | Complete — suite §11, probe; events page, event sheet, Home Coming Up |
| RW-5 | Training rewards 100/25 per verified completion, per-module overrides, one-time backfill, renewal cycles | Complete — suite §11. Verified = walked, signed, or director-marked; a self-tick pays nothing |
| RW-6 | Badges: collection, tiers, three featured on the profile, "View all badges", progress for the owner only | Complete — 14 of 15; **All Set · [Semester] deferred** (needs a per-role semester training set no record defines yet) |
| RW-7 | Admin: reward amounts, caps and switches; corrections; a member's history; backfill button | Complete — #/admin/rewards, probe |
| RW-8 | Ready for the Resource Quiz: ledger `board` per quiz, overall leaderboard with source filter, shop items name where they work | Complete — `board`, quizBoard(), rewardsBoard filters, `works` on every item |
| RW-9 | Privacy notice: rewards, event and sign-up records, badges, shoutout and goal rewards (quiet correction) | **Complete 4 Oct 2026** — he pasted the three corrected sections as a minor fix; checked live the same night: `POST /api {"action":"noticeDoc","docId":"legal"}` returns version 2.1 and section `2-information-we-collect` contains "the Weekly Leaders board, which shows the ten players with the most Who's That Badger? points this week or today" |
| RW-10 | Registries, suite, tier 1, browser proof at 1280/390/320, map, write-back, handoff | Complete — pushed and live 3 Oct 2026 (laptop session confirmed the deploy and both migrations); suite 190/190; browser proof at 1280 and 390; MAP rebuilt in the commit |
| FS-1 | Rewards area in Admin (renamed Recognition by RC-1): one preset selector — Basic, Everything, Off — mutually exclusive; "Customized" when switches differ from the chosen preset (his brief, 3 Oct 2026, 21:00) | Complete — suite §12 (Basic, Customized, needs, Off keeps switches, restore, paused booster resumes 10→20, sabotage off ends effects, nothing recorded when off, underlying shoutout still posts); probe at 1280 (pane, People bar, shop groups, Off hides button, account card and page) |
| FS-2 | Individual switches, grouped: Quiz (Who's That Badger?, leaderboards, recognition rankings, weekly pop-ups, themed modes); Shop and gameplay (purchases, boosters, gifting, sabotage); Profiles (badge earning, badge display); Activity rewards (shoutouts, training, goal progress, goal completion, event views, sign-up links); Future quizzes (Resource Quiz and its leaderboard, shown only once built) | Complete — suite §12 (Basic, Customized, needs, Off keeps switches, restore, paused booster resumes 10→20, sabotage off ends effects, nothing recorded when off, underlying shoutout still posts); probe at 1280 (pane, People bar, shop groups, Off hides button, account card and page) |
| FS-3 | Amounts, limits and badge criteria sit beside the switch they belong to | Complete — suite §12 (Basic, Customized, needs, Off keeps switches, restore, paused booster resumes 10→20, sabotage off ends effects, nothing recorded when off, underlying shoutout still posts); probe at 1280 (pane, People bar, shop groups, Off hides button, account card and page) |
| FS-4 | Switches govern behaviour in BOTH halves, not just the screen: shoutout rewards off stops points/coins/items; shop off refuses purchases; sabotage off refuses sends and ends active effects; pop-ups off stops them for everyone, manual play stays; dependencies (quiz off, shop off) make dependants unavailable with a one-line reason | Complete — suite §12 (Basic, Customized, needs, Off keeps switches, restore, paused booster resumes 10→20, sabotage off ends effects, nothing recorded when off, underlying shoutout still posts); probe at 1280 (pane, People bar, shop groups, Off hides button, account card and page) |
| FS-5 | Off outranks every switch and keeps the previous configuration to restore; nothing earned is lost; unused power-up durations pause while the game is off | Complete — suite §12 (Basic, Customized, needs, Off keeps switches, restore, paused booster resumes 10→20, sabotage off ends effects, nothing recorded when off, underlying shoutout still posts); probe at 1280 (pane, People bar, shop groups, Off hides button, account card and page) |
| FS-6 | Underlying training, goals, shoutouts and events keep working whatever the switches say; global on never overrides a member's own opt-out (pqAuto, pqSab) | Complete — suite §12 (Basic, Customized, needs, Off keeps switches, restore, paused booster resumes 10→20, sabotage off ends effects, nothing recorded when off, underlying shoutout still posts); probe at 1280 (pane, People bar, shop groups, Off hides button, account card and page) |
| FS-7 | Super admins only may change; a summary of what is on; who changed it and when; privacy-notice wording checked against the new behaviour | Complete — suite §12 (Basic, Customized, needs, Off keeps switches, restore, paused booster resumes 10→20, sabotage off ends effects, nothing recorded when off, underlying shoutout still posts); probe at 1280 (pane, People bar, shop groups, Off hides button, account card and page) |

### The Recognition round — his brief of 3 October 2026, 21:08

| ID | Item | Depends on | Status |
|---|---|---|---|
| RC-1 | Names: Admin › Rewards becomes **Recognition**; member Training becomes **Training & Challenges** in navigation, headings and links; the relay's stage label becomes **"Current Stage:"**. Addresses (`#/admin/rewards`, `#/training`) and saved data unchanged | FS-1 | Complete — nav, page heading and module title read **Training & Challenges**, admin pane reads **Recognition**, relay stage reads "Current Stage: Names"; `#/admin/rewards` and `#/module/training` unchanged (probe8 heading check; suite §13; render gate) |
| RC-2 | Manual points: pick one or many members, points, a short reason, review, award. Shared total only (never the quiz score or recognition); "Manual award" in the member's history with admin, date, amount, reason; one press = one award | RW-1, FS-7 | Complete — super admins only (decided 21:10). Picker by name or directorate, review dialog, one key per press so a double press pays once (suite §13: shared total +15, quiz score unchanged, history row "Manual award" with admin, date, amount, reason, repeat key pays nothing; probe8 review and toast at 1280 and 390) |
| RC-3 | Scheduled challenges in Training & Challenges: title, description, optional image, instructions, winning criteria, Chicago start/end, audience (all / directorates / people), entries or participation, prizes (points, coins, badges), states Draft · Scheduled · Active · Awaiting results · Completed; upcoming and active prominent, history separate | RC-1, RC-6 (badge prizes) | Complete — editor with all fields, Chicago times, audience all / directorates / people, Join plus optional entry (decided 21:10); five states; live cards above history (suite §13 states and audience; probe8 create → member joins; probe9 card on the Training & Challenges page) |
| RC-4 | Winners: at the end entries stop and the challenge moves to Awaiting results; a persistent item in the responsible admin's queue until resolved; review entries, pick one or more winners (ties), short explanation, confirm prizes, or close with no winner; automatic only if the challenge was set to; prizes paid once; results shown to the audience | RC-3 | Complete — entries stop at the end, Awaiting Results counted on the Admin tab until resolved, winners with ties and a note, close with no winner, five opt-in automatic rules (decided 21:10), prizes paid once by key (suite §13; probe8: nav count, waiting card, resolve, count gone) |
| RC-5 | Badge images: an image address replaces a badge's icon, with preview, load check, fallback icon, one size everywhere (profile, gallery, shop, prizes), accessible name; centred, no oversized frames | RC-6 for custom badges; built-in badges can take one too | Complete — image address with preview and load check in the badge table; one mark per context (44px gallery, 36px chips and shop, 22px prize line), centred, `object-fit:contain`, no frame; a failed image falls back to the badge's icon; the name is always written beside the art, so the image is decorative to screen readers (probe10 with intercepted images: loaded in gallery, profile, prize line, shop; broken one shows its icon) |
| RC-6 | Custom badges: name, description, icon or image, category, availability, method, optional coin price; three kinds told apart — Earned (criteria), Awarded (by an admin), Collectible (bought); a bought collectible never reads as a verified achievement | RW-6 | Complete — name, description, icon or image, category, availability, Earned (a counter and a number, decided 21:10) / Awarded / Collectible with coin price; bought collectibles labelled "Collectible badge · bought, not earned" and never counted as achievements (suite §13; probe8 shop group; probe10 shop card) |
| RC-7 | Bulk: create many badge definitions (editable table or import template) and award one badge to many members; preview; missing fields, bad image links and duplicates named; per-row result; issuer, date and reason recorded; one press = one award | RC-6 | Complete — editable table with import template, preview naming missing fields, duplicates and bad image links per row; bulk award with review; issuer, date, reason recorded; repeat awards reported as "already had it" (suite §13; probe8: 2 saved, 1 named for correction) |
| RC-8 | Spacing pass over Recognition, challenge cards, badge displays and the quiz: no large gaps, oversized icon areas, uneven padding; balanced with or without images, desktop and phone | RC-1…RC-7, RC-9 | Complete — closer switch rows (44px target kept), criteria and Reward History show a disclosure arrow, a lone challenge spans the row with its buttons on the right, shop Buy rows line up across a row, Feature reads as a button, "View all badges" sized to its words, amount boxes narrowed so Shoutouts stays on one line, Review aligned with its fields (screenshots at 1280 and 390: pane, training, account, badges dialog, shop; no horizontal overflow) |
| RC-9 | A reusable title treatment for **Who's That Badger?** — real text, readable small, accessible — on the pop-up, the leaderboard page and promotional spots | — | Complete — `wtbTitleHTML` in three sizes, real text, white mark on red; on the pop-up header, the leaderboard page and the account card (probe8 dlg-title and quizpage shots) |
| RC-11 | Challenge eligibility: a member sees challenges only once every training currently assigned to them is complete, read from the training completion records (never from pages opened); rechecked whenever assignments or completions change — server-side in both halves, so a hand-made request cannot see or join early | RC-3, training resolveFor | Complete — `assignedTrainingDone` reads completion records (server) and its Mock twin; checked on every read and join, so nothing is cached past a change (suite §13; probe9: INCOMPLETE → no challenges; COMPLETE → shown) |
| RC-12 | "Show Challenges" toggle for the member (own preference): shows or hides challenges for them only; can never reveal challenges before training is complete or while challenges are switched off globally; hiding keeps entries, submissions and rewards | RC-11, FS-2 | Complete — `chShow` preference; switch appears only when eligible and challenges are on; hiding keeps entries and prizes (probe9: toggled off 0 cards, on 1 card; global off → no switch, no challenges) |
| RC-13 | Section order: Goals stays above Training & Challenges in every state; once training is complete, Goals first, eligible challenges below, completed training still reachable without large empty space | RC-11, RC-12 | Complete — Goals first in every state (supersedes the 2 Oct ordering), challenges below Goals once eligible, completed training folded beneath without a gap (probe9 at 1280: goals y=229 above training y=1300; at 390: 252 above 1855) |
| RC-14 | Verification for RC-11–13, each checked before Complete: hidden while training is incomplete · available once all assigned training is complete · the toggle shows and hides eligible challenges · Goals above Training & Challenges in every state | RC-11, RC-12, RC-13 | Complete — all four checks recorded under RC-11–RC-13 (probe9 at 1280 and 390, suite 190/190) |
| RC-10 | Cross-check: permissions, shared balances, feature switches, the 14 existing badges and earned progress still work together; suite, tier 1, browser proof | RC-1…RC-9, RC-11…RC-14, FS-1…FS-7 | Complete — permissions: tier 1 "every action, every tier of caller" 1700/0 and the super-only refusals in suite §13; shared balances: manual awards and prizes reach the shared total only; switches: suite §12 and probe7 (presets, Customized, Off, restore); the 14 built-in badges still list with earned progress beside the custom ones (probe10 gallery); suite 190/190 inside tier 1 |
### Files
`netlify/actions/peoplequiz.mjs` · `netlify/lib/rewards.mjs` · `netlify/actions/content.mjs` (shoutouts, events hook) ·
`netlify/actions/goals.mjs` · `netlify/actions/training.mjs` · `netlify/database/migrations/019_people_quiz/migration.sql` ·
`repo/assets/js/app.js` · `repo/assets/js/pages/events.js` · `repo/assets/css/intranet.css` · `repo/index.html` ·
`repo/modules/legal.json` · `ops/suite_peoplequiz.mjs` · `ops/check.mjs` · `gates/*` registries the tier-1 run names ·
`netlify/actions/rewards.mjs` · `netlify/actions/recognition.mjs` · `netlify/database/migrations/020_recognition/migration.sql` ·
`repo/assets/js/ui/shell.js` · `repo/modules/registry.json` · `repo/modules/training.json` · generated by `node ops/build_public.mjs`: `repo/assets/js/copy-index.js`, `netlify/lib/builtin-notice.mjs`, `netlify/lib/builtin-admintext.mjs`

### Lane
CAREFUL — the database, both halves, the privacy notice.

---

### The polish round — his brief of 3 October 2026, 23:03

**His twelve asks, added as WTB-18 to WTB-29.** Three things stay exactly as they are: the feature
switches (FS-1…FS-7), the one shared points total and coin wallet (RW-1), and the separate quiz
leaderboards (RW-8). **Every item is verified before it is marked Complete** — his words — and the
row says what changed and how it was checked, behaviour AND appearance, as above.

The "Found" lines were read from the code at commit `5742662` on 3 Oct 2026. Where a line says
*not reproduced*, the cause was read, not watched happening.

| ID | Item | Depends on | Status |
|---|---|---|---|
| WTB-18 | Easier to find: red pulsing launch button, the top-navigation icons back, a weekly "Play Now / Maybe Later" invitation, a still version for reduced motion | FS-2 (pop-up switch), WTB-16 | **Complete 4 Oct 2026** — red launch disc with a gentle beckon, still under reduced motion (measured: `pq-beckon` 2.6s / `none`, red at 1280 and 390); nav reads "Training" and every icon shows at 1280 and 1120 (16px each, one row); invitation walked over a moved clock: weekly opening on the week's first arrival, invitation Thursday when not played, nothing after Maybe Later, nothing Friday, nothing the week after a Monday answer. Suite: `playedWeek` reads saved answers only |
| WTB-19 | SPILL roles: use each person's recorded SPILL role; a Coordinator is never labelled or graded as a Student Supporter | — | **Complete 4 Oct 2026** — cause: the field held one value, so a person in two SPILL roles could only be stored as one; the quiz code read the right field. Now a list in both halves (upload, `spillRolesOf`/`hasSpillRole`, desk gate, training, People, grading); `pqSpillName` names only the three real roles. Suite: two roles stored in roster order, right on either, wrong on a role not held, a blank role never asked, the desk refuses a Coordinator + Student Supporter. **Closed by his ruling, 4 Oct 2026:** the 5 leaders stored as Student Supporter are correct; no roster change.  |
| WTB-20 | First-play tutorial: interactive, skippable, replayable from Settings, enabled features only; no admin tutorial | FS-2, WTB-24, WTB-27 | **Complete 4 Oct 2026** — six-step tour over the game's real controls, skippable at every step, replayable from Settings, steps for switched-off features left out; browser walk at 1280 and 390 stepped all six |
| WTB-21 | Coins follow challenge and variety: difficulty, breadth of categories, new faces, improved misses, correct under sabotage; shown before the round; no farming; multipliers stay points-only | RW-1, WTB-3 | **Complete 4 Oct 2026** — `netlify/lib/economy.mjs` and its Mock twin, held equal by the suite; variety rate shown on the start screen before a round ("Coins ×1.25 · 6 of 6 question types"); bonuses for a new face, a fixed miss (10 a week, not inside one round), a right answer under sabotage, a round of 5; boosts multiply points only. Browser: coins in each reward equal the wallet change (+9, +14, +7, +4, +8) |
| WTB-22 | Shop prices that feel earned: base, floor, ceiling, modest progression, price locked during purchase; super-admin settings and a fixed-price override in Admin › Recognition; four worked player examples | WTB-21, FS-3 | **Complete 4 Oct 2026** — base, floor, ceiling, modest movement, help for new and struggling players; a 15-minute quote so the price cannot move during a purchase; Admin › Recognition holds coin rates, price rules, limits, a per-item fixed price and four example players. Browser: a fixed price of 10 reached the shop, Buy → "Buy Lake Blue Ring for 10 coins?" → Confirm took exactly 10 |
| WTB-23 | Question variety: fewer repeats across questions and rounds; unfamiliar and missed faces first with some review; harder questions about well-known people; varied distractors | WTB-21 (the "new face" and "improved" signals) | **Extended by AM8-4 (no repeat inside a look-back window; distractor sets rotated; answer positions balanced) — amendment 8, 5 Oct 2026; open.** **Complete 4 Oct 2026** — never-met faces and missed faces first, familiar faces (3 unassisted right answers) move to harder questions; one answer per question id, saved once and paid once (suite: a resend returns the saved result and pays nothing) |
| WTB-24 | Abbreviated names: full name, both initials, first initial + last name, first name + last initial; both directions; never ambiguous; initials never count as knowing the full name | WTB-15 (recognition) | **Complete 4 Oct 2026** — four name forms both ways; a form that two people share is never used; initials never count toward names learned (suite: Ivy and Ian share initials). Seen in the browser at 390: "N. Lindqvist", "W. Pemberton" |
| WTB-25 | Find Everyone: at least three correct people, plausible distractors, varied count, clear "select all" cue; another format when the roster cannot support it | — | **Complete 4 Oct 2026** — Find Everyone needs at least three right faces (server refuses two); "Choose all matching people." under the prompt with a count of faces chosen |
| WTB-26 | Progress kept: an outside click never closes the game; Keep Playing / Save & Exit; resume without double rewards or double power-ups; more room around Check | — | **Complete 4 Oct 2026** — a click outside does nothing; Close or Escape mid-round asks Keep Playing / Save & Exit; Resume at the saved question after navigating away and back; Check stands apart and Next arrives on its own row. A defect found and fixed in the walk: the verdict box stretched to 280px tall in the column layout and pushed Next off a 900px screen |
| WTB-27 | A reward pop-up after each correct answer: points, multiplier, coins, bonus; brief, reduced-motion aware, never blocking; shows exactly what was credited | WTB-21, WTB-26 | **Complete 4 Oct 2026** — a short count-up over the question after every full-marks answer, never taking a click (`pointer-events:none`), still under reduced motion; its coins equal the wallet change in every case walked |
| WTB-28 | "Ways to Earn" view in the game: every enabled activity, its reward, eligibility, daily or weekly cap, remaining allowance, a link to it | RW-2…RW-5, RC-3, FS-2 | **Complete 4 Oct 2026** — Ways to Earn lists every enabled activity with reward, who and when, limit and what is left today; scrolls sideways inside its own box at 390, the page does not |
| WTB-29 | Help rewritten in his game-style wording; amounts read from the live configuration; disabled features hidden or marked unavailable | WTB-21, WTB-22, WTB-28 (all wording about coins) | **Complete 4 Oct 2026** — his wording: a mechanical string diff finds 11 of his 12 rows identical; the twelfth, "Recognition · Familiar Faces", is replaced by the Weekly Leaders row because his Priority 1 (3 Oct, 23:20) removed that ranking. Amounts read from the live settings; switched-off features left out |
| WTB-30 | Weekly Leaders replaces "Most Recognized by Other Members": top 10 players by Who's That Badger? points this Chicago week (default) or today; semester and all-time boards kept; pop-up, leaderboard page, help and notice text updated | WTB-15, FS-2 | **Complete 4 Oct 2026** — his Priority 1, built first. Server and Mock; the `recognition` switch keeps its key and now governs this board (browser: off → the board is gone from #/quiz, on → back). Every period button readable at 1280, 1120, 768 and 390 after a fix (labels had been cut to "Fall …" and "Sup…") |
| WTB-31 | More profile rings — blue, green, purple, teal, silver, multicolour and glowing — previewed and worn from Settings; the "Name Ace" title renamable in Admin › Recognition everywhere it appears | WTB-22 | **Complete 4 Oct 2026** — his Priority 2. Rings sit outside the photo (a 2px white gap, then the colour); glows stop under reduced motion and the game's Animation switch. Browser: bought two, the Settings picker showed both, wearing one changed the wearer's own board row at once; the multicolour ring kept initials readable after a fix. Rename: "Face Finder" reached the shop; blank restores the shipped name (suite) |
| WTB-32 | One short instruction under each question ("Pick the matching face.", "Choose all matching people.", "Match their name and directorate.", "Use fewer clues. Earn more."); compact labels; detail in Help | — | **Complete 4 Oct 2026** — his Priority 3. Seen in the browser at 1280 and 390 |

---

### The polish round and his brief of 4 October 2026 — closed

**WTB-18 to WTB-32 (the Who's That Badger? polish round) were built and published in 4091f31, and the thirteen asks AD4OCT-1 to AD4OCT-13 and AD4OCT-2b were completed on 4 Oct 2026; all are archived in RETIRED.** His build-order rulings of that day (AD4OCT-7 and AD4OCT-2 start with Events) were followed and are spent; the AD4OCT-6 reopening was withdrawn by his later ruling the same day.

---

# HIS ADDENDUM OF 4 OCTOBER 2026 (EVENING) — COMPASS, ROLES, CHANGE HISTORY, GAMES

**Source:** `_xfer/overnight-20261004/addendum-20261004.md`, approved by Nicholas on 4 Oct 2026 for the overnight run, and
the Compass staging queue `_xfer/compass-staged-8c1c0a0/QUEUE-COMPASS.md` (imported here as BC-*). Criteria below are
taken from those two files. **Order of work (dependency order, the addendum's):** integrate Compass (BC-10) → multiple
roles (MR) → Change History (CH) → finish Compass (BC) → Who's That Badger? formats (WTB-33…36) and the leaderboard pop-up
(LB) → Find That Building! (FTB) → integrate, check, publish. Publishing is authorized once `brief.md`'s push conditions
hold; drafts (questions, locations, buildings) stay unapproved and invisible to members, which does not block publishing a
feature dark or with approved content only.

**Shared rules for every game addition (his §2):** one shared points account and one coin wallet, separate standings;
every award counted once under one dedupe key, caps, boosts and duplicate protection across all formats; saved rounds,
Save & Exit, Learn First, Undo, Clear, short gesture demonstrations, keyboard and list alternatives for every drag or map
interaction; opening, viewing or showing something never earns and is never recorded; an item or boost a format cannot
use stays unconsumed.

| ID | Item | Depends on | Status |
|---|---|---|---|
| BC-07 | Compass: modes, compatible shop items and badges | BC-05, BC-06 | **Extended by AM8-1 and AM8-2 (every mode choosable directly; the choice holds; Mix It Up) — amendment 8, 5 Oct 2026; open.** **Complete 5 Oct 2026 (modes BATCH-22; the rest BATCH-23).** **Shop and boosts (§11):** every shop item declares where it works (`works`); the Point Boost and a gifted Helping Paw work in Who's That Badger? and Badger Compass, every other item in Who's That Badger? only — said on each shop and inventory card while Compass is on ("Works in Who's That Badger? and Badger Compass." / "… only."), before purchase and use. In Compass the boosts add as they do in the quiz (2× and 1.5× make 2.5×, at most 5×) and multiply only the points a PAID answer earns — never its coins, its marks (the attempt's `earned`), familiarity or learning evidence; each keeps its own duration, used up one per paid answer, right or wrong, and by nothing else: not Learn First, a Second Look, practice, a repeat, an answer over the day's allowance, a withdrawn question, or any answer while boosters are switched off (the boost waits, unused). A Compass question that can pay shows the boost that will apply ("2× points"); the verdict says "with a 2× boost". No other item is read or consumed by a Compass answer. Learning cards, source links, the explanation and Second Look stay free; basic hints are free (BC-12.13). **Reading recorded:** the suggested items Source Scout and Narrow the Trail are not built — the free Hint already reveals one relationship or source section, and a paid version of the same help would make accurate help cost coins, which §7 rules out; Study Buddy is the existing gift; Trail Styles are the existing rings and collectibles. **Badges (§11's table):** First Bearing (a first round of three or more answers), Resource Explorer 5/15/30 (resources answered about), Connection Maker 5/15/30 (situations about which resource fits), Next Step Navigator 5/15/30 (resources whose first step was chosen right), Return to the Trail 4/8/12 (distinct weeks, need not be in a row), Lasting Bearings 5/15/30 (resources Retained: purpose and an application each remembered a day or more apart), Team Pathfinder (practised in a week when everyone together reached the Support Together goal). Derived from answers on every read in the shared badge collection (`CP_BADGES`, `cpBadgeDates` in `netlify/lib/compass.mjs`, read by `badgesFor`), so each is held once at its tier; a Second Look, coins, boosts, gifts, familiarity and claims of use count for none; no wording says a member used a service; unearned ones are out of sight while Compass is off. **Tiers adjustable** through the shared badge tools: the seven lists are counters any custom Earned badge can use, at any number. **Challenges (§12):** a Compass challenge is an ordinary challenge (dates, audience, assigned training first, prizes paid once) with a new automatic rule, "Top N by Badger Compass points during the challenge" (`topCompass`, both halves, the full form and the challenge wizard). Evidence in `_xfer/overnight-20261004/b23/`: `suite-compass-b23.log` 218/0 (the badges' evidence by hand and as twins; on the real function: the shop's `works`, a boost doubling a paid answer's points and not its coins, practice, a Second Look and a repeat using none, a wrong paid answer using one, boosters off using none and the boost waiting, a quiz-only item never used, the seven badges with progress, the counters offered to a custom badge, unearned badges hidden while Compass is off, a Compass challenge settling itself on Compass points); `suite-pq-b23.log` 267/0; `b23-walk.txt` 18/18 at 1280 and 390. Earlier: The mode framework of §12, one selection rule each over the bank's own formats (`CP_MODES`, `CP_MODE_FMTS` in `netlify/lib/compass.mjs`, Mock twins held equal): Find the Starting Point, Resource Relay, Campus Connections, Source Sleuth, Open-Book Expedition, Refresh Week, Support Together, and the supplement's Campus Quest. A list mode takes one question from each stage in turn, so no format repeats while another has content; Resource Relay is three linked stages in order — the need, how to reach it, a next step — on the first stage's resource where the bank allows; Refresh Week brings back a resource whose question was rewritten since the member answered it, then what is due, then what they practised longest ago; Open-Book Expedition puts the Resource Finder beside every question and records each answer as open-resource practice; Support Together plays the ordinary mix and shows everyone's learning checks this week against a shared goal (one number, nobody named or ranked). Every mode is in More Ways to Practice (Play, or "Nothing to play yet"); ordinary practice stays on the start screen whatever is featured; no timer, no speed bonus. **This Week:** `featured` in Compass's settings — none (the default: a featured mode changes what members are offered first, so it waits for a super admin), Take Turns (a week each, by the calendar) or one mode — set in Recognition › Badger Compass's settings and in Set Up the Games (a new step, same action and field), shown as the start screen's "This Week: …" button. **Reading recorded:** the supplement's themed weeks are the same rules under the master prompt's names — Connection Week is Campus Connections, Referral Relay is Resource Relay, Resource Detective Week is Source Sleuth — and Campus Quest is its own mode. Evidence in `_xfer/overnight-20261004/b22/`: `suite-compass-b22.log` 196/0, `b22-walk.txt` 44/44 at 1280 and 390, screenshots. Earlier: **sources recovered 5 Oct 2026** (`_xfer/overnight-20261004/compass-sources/`, sha256 checked); reconciled in the item's section, build owed. Earlier: **held with BC-12.13** (reading recorded 4 Oct 2026, 23:10): which Compass modes exist beyond Quick Practice, Adventure and Review, which shop items a Compass format may use, and which Compass badges there are — and what earns them — are reward decisions his master prompt specified and this folder does not hold. Already true and kept: no shop item is read or consumed by a Compass answer (`compassSubmit` touches no inventory; the comment above it says no shop item lists Compass yet). On the end-of-run list |
| BC-08 | Compass: settings and Recognition › Compass administration — review, approval, aggregates | BC-04–07 | **Complete 4 Oct 2026** — Admin › Recognition › Badger Compass (super admins only): the inventory (questions approved, draft, withdrawn, needing rewriting; location records checked, approved here, unverified), the settings, and the review of every question with its options and accepted answer and a group count that stays hidden until enough members have answered. Location records are approved here too, both halves, and a map question cannot be approved while a record it rests on is unverified (every map question in today's bank rests on a checked record, so the rule was exercised by marking one unverified inside the page). The demo's review and settings saves now record their before-values. Checked: demo at 1280 and 390, 21 of 21; server, `ops/suite_compass.mjs` 125 passed. Also fixed: the wallet chips said "1 Coins" and "1 Points" |
| BC-09 | Compass: verify the experience | BC-03–08 | **Complete 5 Oct 2026 (BATCH-43):** on the integrated tree after Find That Building!, ops/suite_compass.mjs prints 264 passed, 0 failed — server and Mock grading, alternative valid answers, partial credit, saved rounds, caps, duplicate submissions and the feature switches among its cases; the Resource Finder's map, drawn in the demo, is byte-identical before and after (the map and its strip: 179,622 bytes at 1280, 179,804 at 390, the same hash from the build before FTB and the build after BATCH-43; probe _xfer/overnight-20261004/b43/bc09_map.mjs). His §8 table is BC-12.15. |
| BC-10 | Compass: integrate staging commit 8c1c0a0 into this tree | BC-09 + the handoff | **Complete 4 Oct 2026** — all ten pre-images present; the patch applied three-way on 03b4d4d with no conflict and no line of this run's work removed (the 34 lines it takes out of app.js are its own map refactor and seed lines); copy index, admin text and builtin-compass regenerated, not taken from the patch; migration 022 was free; `compass_settings` and `compass_review` joined the restore point in both halves and `compass_flags` is named as member records (p11_siteroll 5 passed); the demo's list also gained the `reward_settings` it had missed since 3 Oct; coverage level at 407; the finder's map base layer byte-identical before and after (168,055 bytes); the Compass suite joined the check (120 passed); check and --browser: everything passed. Dark on the live site until a super admin switches it on |
| BC-11 | Compass: release | BC-10 | **Complete 5 Oct 2026** — published dark and kept so through BATCH-11 to BATCH-14 (deploy records in the run ledger). Inventory, read as counts inside the live database — no rows and no names left it: Badger Compass is ON for members (`features.on.resourceQuiz` and `resourceBoard` true — a super admin switched it on; this run did not); 378 question approvals and 0 hidden recorded in `compass_review`; 127 location approvals; the drafts setting unset (the default). The files: 430 questions, all draft in `compass-bank.json` (approval is given in the site, not the file), and 138 location records, 11 checked against the provider and 127 unverified in the file, each of those 127 carrying a live approval. Whether every approval still stands is the admin pane's own count: an approval lapses when its evidence changes |
| BC-12 | Compass: Interactive Resource Adventures, BC-12.1 to BC-12.16 | BC-04 | **Extended by AM8-1 (12.12: every adventure format choosable directly) and AM8-6 (12.15: verification across rounds) — amendment 8, 5 Oct 2026; open.** **BATCH-22, 5 Oct 2026: 12.12 Complete; 12.14's member half Complete (authoring still open).** **12.12:** the themed weeks are BC-07's modes (Campus Quest; Connection Week = Campus Connections; Referral Relay = Resource Relay; Resource Detective Week = Source Sleuth); the adventure mix stands. **The learning passport:** "This Week's Passport" on the start screen, one stamp for each kind of activity with content, filled for the kinds the member completed this week (from their answers, nothing else), saying "A record of the kinds of activity you tried this week. It is not a route to walk."; no animation, so nothing to reduce. **12.14, members:** Compass's Settings list the activity types (Quick Questions, Map, Matching, Sorting, Ordering, Build a Referral, Conversations, Missing Piece, Detective; `CP_TYPES`); one switched off is never served, in any mode — except a resource's first question, what it is for, which is how every resource is met — stored as the member's own preference `cpOff`; a line names any learning dimension the choices leave unpractised (master prompt §13), and says nothing otherwise. **Found on the way:** the board's new field for the switched-off types was first called `off`, which already means the whole game is switched off; an empty list read as "switched off" in the browser and closed the game — renamed `typesOff`, and the suite now refuses a board that carries `off` while the game is on. Evidence in `_xfer/overnight-20261004/b22/`. 12.1–12.3, 12.5, 12.6 verified in staging; 12.4 built; 12.12 mix built. **Batch of 5 Oct 2026 (BATCH-21): 12.8's gap, 12.9, 12.10, 12.11 and 12.13's hints Complete.** **12.8 gap:** after Check the referral is put together from the chosen resource's own catalog lines — what it is for (`what`), the chosen first step, what to check first (`limits`, only where the catalog states one) and the official page — as plain text the member edits and copies (`cpReferralDoneHTML`); what is typed stays in the round in this tab and is never sent. **Reading recorded:** the purpose and condition cards join at Check, not before, because each candidate's purpose shown before choosing is Learn First's job, which is recorded as help; scoring stays suitability and a useful next step. **12.9 Choose Your Route:** a new shape, `pick: "route"` — turns (`nodes`: what happened, the choices, where each leads) and endings (`ends`: full, half or no credit, sent only after Check); `cpGradeRoute` walks the route on the server and the Mock (`cpGradeRouteM`), refusing a choice a turn does not offer, a route that stops before an ending, or one longer than eight turns; `cpRouteProblems` refuses at authoring a loop, an unreachable turn, fewer than two supported endings or none less than supported. Three conversations authored as drafts in `tools/make_compass_route.py` (writing help, groceries, career-fair clothes): asking for more and checking a source (the resource's card shown in the conversation) are real choices that change the next turn; every conversation has two or three supported endings; booking for the student earns half and says nothing was booked; promising what the catalog does not say, rewriting someone's work or brushing them off earns nothing; every ending rests on its resources' catalog lines (`ev`). Served as turns and choices only; the adventure mix's short-scenario slot takes a live conversation first. **12.10 Spot the Missing Piece** and **12.11 Resource Detective:** 20 drafts each from the catalog (`tools/make_compass_evidence.py`, a second run adds 0). Missing Piece shows a peer's referral (`quote`) and offers KINDS of detail, never values — what it helps with, how to take the first step, who can use it (offered only where the catalog's eligibility narrows it), its phone number, street address, opening hours; the quote uses the catalog's `best`, never its `what` (found: RecWell's `what` already says how to start, so the step would have been offered as missing while the quote gave it). Detective shows the resource's own card as the excerpt — its four lines unlabelled, its official page, "Reviewed" and the catalog's date — and asks for the first-step line or the eligibility line; it is open-resource practice (`open`), never unaided recall. **12.13 hints Complete (shop effects with BC-07):** a free Hint on boards, sorts, orders and routes (`compassHint`, both halves, a read — nothing written, no Change History row): one link not yet made, one ordering rule being broken, or the source line the author marked for this turn of a route; once per question (per turn on a route); the answer it helps is sent as assisted, so it is never unaided evidence. **Reading recorded:** a plain choice has Learn First and no hint, and Build a Referral has none — its only relationships are its answer. Drafts only, none approved by this run; members meet none until a super admin approves them. Evidence in `_xfer/overnight-20261004/b21/`: `suite-compass-b21.log` 170/0 (bank checks for all three formats, route marking and authoring by hand, hints by hand, the twins over every bank question with a deliberately broken route grader and hint caught, on the real function: a route served without its endings or hint text, full, half and none, an early stop refused, a hint for a board and for a route's turn, a plain choice refused a hint, both evidence formats served and marked); `b21-walk.txt` 63/63 at 1280 and 390 (the route: the card joining the conversation, a hint, Undo, keyboard, nothing judged until Check, Correct, the ending and the other that works, the hint recorded as assisted; the quote; the excerpt, its page and date, keyboard, recorded open; a board's hint naming one right link; the finished referral built from the resource's lines and kept while the screen repaints) and screenshots. **12.16 Complete 4 Oct 2026**: both facts checked against the providers' pages the same night — The Open Seat: "Any UW–Madison student is eligible to use the pantry", no Wiscard; Writing Center: booking is now https://writing.wisc.edu/make-a-writing-appointment/ (the old /individual/ answers 404) — corrected in the catalog's source CSV and rebuilt through CAT-1; the catalog diff is four lines (the-open-seat `limits` and `eligibility`, writing-center `actUrl` and `book`), and the one question resting on them, ac-writing-center, was restamped (`node ops/compass_stamp.mjs --check`: 0 stale). A live saved override of either resource, if one exists, still shows the old wording until it gets the same correction — the live database was not read for this. **12.7 Complete 4 Oct 2026**: Sort the Support — the cards to sort above the groups they go in; tap a card, then each group it belongs in (it stays chosen, because one card often belongs in several), or drag it onto a group; a chip's ✕ takes it out; Enter and Space sort as a pointer does; a phone and the List view show each card with its groups as switches. The groups are the catalog's own channel words (In person, Online, By phone, By email) and the key is each card's own `modality`, from resources the field audit marks ready to ask where they are offered, none with crisis or 24/7 content. 24 drafts over 84 resources (`tools/make_compass_sort.py`, deterministic: a second run adds 0), each with a card in two or more groups, every group used and a key of at most half the board; the explanation quotes each card's whole catalog entry. Drafts, never approved by this run: with drafts off — the shipped setting — no member meets one until a super admin approves it. Graded by the existing pairs grader, rule many, in both halves. Evidence (`_xfer/overnight-20261004/bc12-7/`): the walk 18/18 at 1280 and 390 (tap, drag, keyboard, a card in two groups, removal, the nudge when no card is chosen, Check's marks, the phone's switches); the real function 8/8 (served without its key, full marks once, a wrong link cancels a right one, malformed answers refused, nothing shown with drafts off); the suite's new bank check and two grading cases. **12.8 Complete 4 Oct 2026**: Build a Referral — two choices, who can help and a first step, and the referral they make drawn beneath as it is built (changing either choice, Undo or Clear changes it until Check) with a link to the chosen resource's official page; after Check, every referral that works. Graded in both halves by a new shape, `cpGradeCombo`: half for a resource that fits, half for a step that is valid for THAT resource; every valid pair earns full marks (his "different valid combinations"); a resource that does not fit earns nothing. Read recorded: "editable" is the referral changing with its choices until Check — no free text is typed or stored. 8 drafts from the staging slice's authored need-to-resource scenarios (suitability is theirs), first steps from the catalog's own `step`: the right resource's own step and the catalog's general "Open the official page for current access details." are valid; the wrong steps are other services' steps that no other resource uses; never a phone number; 8 of the 16 scenarios had no step of their own and were left out (`tools/make_compass_referral.py`, a second run adds 0). Drafts only — with drafts off nothing is served. Found on the way: Clear reset every non-ordering answer to an empty list, so after Clear a referral's choices were dropped and the answer arrived empty — Clear now resets each shape to its own empty answer. Evidence (`_xfer/overnight-20261004/bc12-8/`): the walk 24/24 at 1280 and 390 (build, change, Undo, Clear, keyboard, the source link, half, full for each valid pair, nothing for a resource that does not fit, the referrals that work); the real function 9/9 (served without its key, its fitting resource or the steps' owners; the four grades; malformed answers refused); suite: five grading cases, the twins agree on every bank question, the bank checks for referrals; Sort the Support re-walked 18/18 and 8/8 after the Clear fix. **Sources recovered 5 Oct 2026** (`compass-sources/`, both sha256 checked, both read to their last line); every sub-item reconciled in the item's section (12.8 gains its purpose and condition cards; 12.9–12.14 are build items, no longer held). Earlier — **12.9, 12.10, 12.11, 12.12's themed weeks and passport, 12.13 and 12.14 held — the run's reading, recorded 4 Oct 2026, 23:10:** their source (his Badger Compass master prompt and the supplemental prompt of 4 Oct) is not in this folder — `_xfer/compass-staged-8c1c0a0/QUEUE-COMPASS.md` carries one line each — and each needs what a line cannot give: authored scenarios with branches and endings (12.9 Choose Your Route), approved provider excerpts with review dates (12.11 Resource Detective), a ruling on which true details count as unnecessary (12.10), or reward design (12.12's four themed weeks, 12.13's hints and which shop items Compass may use, 12.14's authoring scope). Built from one line each, they would be his game design invented, so they wait for his answer on the end-of-run list. The drafts 12.7 and 12.8 add, like BC-13's, are unapproved: members see none until a super admin approves them |
| CAT-1 | The resource catalog's generator reproduces the shipped catalog | — | **Complete 4 Oct 2026** — `ops/build_resources.mjs` now reads `docs/sources/resource-finder-v5/catalog-overlay.json` (tracked): the catalog's notes and featured lists, and per resource the tags, aka, long text, action label and step that arrived through other writers; it refuses an overlay id the build did not produce. Proof: a rebuild from the source as it stood before the BC-12.16 corrections, then the fold's terms step, equals the committed `resources.json` byte for byte (490,821 B), and the address manifest is identical. After the corrections the diff is BC-12.16's four lines only |
| BC-13 | Compass: one or two draft questions for every one of the 304 resources (his addendum 3, 4 Oct 17:16) | CAT-1 | **Extended by AM8-3 (the quality audit; facts only from the catalog) — amendment 8, 5 Oct 2026; open.** **Complete 4 Oct 2026, drafts only — none approved.** Inventory: approved 0 · draft 398 (the staging 104, plus 294 built from the catalog: 170 what-is-it-for, 124 how-to-use-it) · no fair question 105 resources. Coverage, counted from the bank file by `python3 tools/make_compass_bank_wide.py --coverage`: 304 resources · one draft 46 · two drafts 132 · three or more (the staging slice) 21 · none 105. None, by reason — 36 safety-sensitive (crisis, around-the-clock, violence, addiction or loss content), held for the same safety review as the audit's crisis list: access-community-health-centers, actively-moving-forward-young-adult-grief, adaa-online-peer-communities, agrace-grief-support-center, alliance-of-hope-after-a-suicide, badgersafe, counseling-psychology-training-clinic, eating-disorders, emergency-ride-home, gilda-s-club-wisconsin-living-with-loss, griefshare-groups-in-madison, gynecology, iss-emergency-financial-assistance, lgbt-national-help-center, medical-withdrawal, narcotics-anonymous-badgerland-area, never-use-alone, partnership-to-end-addiction-helpline, pet-loss-resource-center, psychiatric-and-primary-care-services, psychology-research-and-training-clinic, reporting-discrimination-or-bias, restraining-order-and-survivor-advocacy-clinic, safe-communities-recovery-coaching, samhsa-national-helpline, solstice-house-peer-warm-line, syringe-services-and-safer-use-supplies, tellurian-behavioral-health, the-trans-lifeline, titleix, together-in-pet-loss-uw-veterinary-care, uhs-grief-support-group, uhs-sexual-health, uwill-individual-counseling, warmline-directory, wisconsin-addiction-recovery-helpline; 26 the purpose sentence names the resource or the group it serves, so a what-is-it-for question would test nothing — and every resource opens on that question: asian-pacific-islander-desi-american-student-cen, black-cultural-center, business-study-cooperative, dogs-on-call, guts-conversational-english-groups, guts-study-skills-appointments, guts-study-skills-workshops, indigenous-student-center, kayak-canoe-and-paddleboard-hire-on-lake-mendota, latinx-cultural-center, little-hearts-project, mhs-let-s-talk, nami-dane-county-support-groups, nutrition-access-program, peace-english-cultural-exchange, posse-program, prayer-and-reflection-rooms-on-campus, recwell, sprintax-tax-preparation, therapy-for-black-girls, uhs-mhs-workshops, uhs-nutrition-services, university-special-student-services, wiscard-office-your-campus-id-card, wisconsin-tribal-educational-promise, yoga-and-pilates-classes-on-campus; 22 excluded by the field audit (deprioritized in the finder): basic-needs-resources, bipoc-mental-health-resource-guide, campus-lactation-space-map, emergency-support, find-tutoring-learning-support, inclusive-therapists, mental-health-services, national-queer-and-trans-therapists-of-color-net, occfr-child-care-search-referrals, occfr-family-child-care-programs, off-campus-housing-services, off-campus-mental-health-care, pregnancy-parenting-rights-accommodations, prevention-services, psychology-today, recognize-respond-refer, student-mental-health-hub, suicide-prevention-and-mental-health-promotion, thrive-workshop-series, violence-prevention-workshops, wisconsin-discovery-portal, wisconsin-scholarship-hub; 21 crisis or 24/7 content, held by the field audit for a current authoritative source and a safety review: 988-suicide-crisis-lifeline, alcoholics-anonymous, crisis-text-line, dane-county-rape-crisis-center, domestic-abuse-intervention-services, free-narcan-fentanyl-test-strips, hiv-post-exposure-prevention, journey-mental-health, medical-care-after-an-unwanted-sexual-encounter, osas-crisis-loans-and-grants, safewalk, social-justice-center-willy-street-pantr, stalking-resources, student-parent-emergency-child-care-grant, the-trevor-project, uhs-24-7-medical-advice, uhs-24-7-mental-health-crisis-support-line, uhs-medical-services, uhs-online-symptom-checker, university-survivor-services, uwpd. Rules the generator (`tools/make_compass_bank_wide.py`) holds: each question quotes its resource's own `what` or `modality` (a purpose answer may have the resource's own name taken out, "Get groceries through Bethel Food Pantry" → "Get groceries", 26 such); wrong answers are other real resources' own sentences from a different topic; every resource given drafts gets a what-is-it-for question first, because a round opens each resource on it and a resource is Recognised only on it; a how-to-use-it question only where the right modes are no more than the wrong ones; no who-can-use-it drafts, because the catalog's eligibility lines overlap and a wrong answer could describe people who may also use the resource; ids no longer than the 48 characters the server accepts. Checked: `node ops/compass_stamp.mjs --check` 398 questions, 0 stale, 0 unstamped; `node ops/suite_compass.mjs` 126 passed, 0 failed, its bank section now checking the staging slice and the catalog-built drafts separately; spot check of 20 random new drafts (seed 20261004), every accepted answer supported by the quoted field — np-buckys-pell-pathway, ch-wud-distinguished-lecture-series, np-uw-madison-events-calendar, np-doit-repair, np-al-anon-family-groups, ch-uhs-athletic-training, ch-library-research-tutorials, np-mercile-j-lee-scholars-program, ch-find-your-people, ch-sport-clubs, np-l-s-academic-deans-services, ch-international-peer-navigator-program, ch-slow-food-uw, ch-wisconsin-union-directorate-wud, np-student-organisation-directory-win, ch-bakke-recreation-wellbeing-center, ch-find-a-volunteering-opportunity, np-smart-recovery-meetings, np-student-employment-peer-advising, ch-roundtrip-ride-matching. `netlify/lib/builtin-compass.mjs` 160,551 B → 599,102 B; the function bundle builds, 5,953,681 B → 6,045,132 B (Netlify deploy records of aaa9d84 and e3e826b). Published 4 Oct, deploy `6ac2da24…` |
| MR-1 | Multiple roles: audit every place a role is assigned, both halves | — | **Complete 4 Oct 2026** — scope: the SPILL roles, the one role kind a person holds several of at once (his example names two of them); a title, a level and a directorate stay one per person by design, and permissions were already a set. Written at: the person page and the admin person page (in-place editors), the Add Person wizard and form, the person save (`adminSavePerson`), the roster import, the roster tidy (spelling only) and the merge — server and Mock for each. Read by: the SPILL desk (`hasSpillRole`), training (`inSpill`), the People quiz, the directory pill and filter, the roster export |
| MR-2 | Multiple roles: the stored set, the migration, add versus replace, imports | MR-1 | **Complete 4 Oct 2026** — the cell already held a set (WTB-19): role names in the roster's order, once each, so every single role is kept as written and no migration was needed. New, both halves: `roles.spillRole.add` / `.remove` beside `fields.spillRole` (replace the set); imports ADD by default and `spillMode: "replace"` replaces, the preview saying "Adds …" and "Removes …" per person, with a tick box for replace on the import wizard; a merge keeps both accounts' roles. Found and fixed on the way: the server's merge copied no profile field at all (it tested `f.profile`, which the server's registry leaves unset), so a live merge never carried a field across; the demo always did |
| MR-3 | Multiple roles: multi-select controls wherever a role is assigned | MR-2 | **Complete 4 Oct 2026** — one checkbox per SPILL role on the person page, the admin person page (a free text box until now), the Add Person wizard and the Add Person form; the drop-down of every combination is gone. Walked at 1280 and 390 |
| MR-4 | Multiple roles: display, filters, access, training, quizzes | MR-2 | **Complete 4 Oct 2026** — the directory's SPILL filter offers every role (Coordinator and Response Coordinator added beside Student Supporter); the pill names every role. Access, training and the People quiz already read the whole set: a person left holding Response Coordinator alone still opens the desk and keeps their training, checked in both halves |
| MR-5 | Multiple roles: Change History wording and the end-to-end test | MR-3, MR-4 | **Complete 4 Oct 2026** — Change History reads "Added Response Coordinator to June Halloran's roles. Student Supporter remains assigned." (removals and what remains likewise). A person save now records the changed fields on both sides; it used to record the whole posted record as the after-value, so every untouched field read "from blank". His test, demo at 1280 and 390 (50 of 50): both roles assigned and saved; reopened in the admin page and an unrelated field saved; signed out and in; exported and reimported; one removed — the other remains, the desk opens, training answers. The same flows against the real server in `ops/suite_areaimport.mjs` (62 passed) |
| CH-1 | Change History: Important, All changes and Dashboard over one log | AD4OCT-9 | **Complete 4 Oct 2026** — three views over the one log; All Changes is the server's own paged list, untouched by any rule. Checked at 1280 and 390: a rule saved, and All Changes' count is the same before and after (10 → 10). A viewer saving their own view is presentation and leaves no row (asMaintenance on the server, the demo's quietPut); the organization default is a site setting and is recorded · **extended by CH-8** (AM4-7) |
| CH-2 | Change History: "Customize this view" and the default important set | CH-1 | **Complete 4 Oct 2026** — areas, actions (ten kinds), who made them (members, administrators, automated, and the viewer's own); More Options: bulk or one at a time, importance (important, or important and everyday), routine activity, two threshold sliders that show their exact value ("3 records"), following, order, grouping and the landing view. Default important set as he listed it; quiz rounds and games are routine. No horizontal scroll at 1280 or 390 |
| CH-3 | Change History: per-event actions, why-shown explanations, precedence, preview | CH-2 | **Complete 4 Oct 2026** — every change offers Always Show This Type, Show Only in All Changes, Follow This Item and Reset to Defaults; every shown change says why ("Shown because this changed member access."); the panel lists the order rules apply in; before saving: "Would show 0 more and hide 3 of the last 7 days' events." |
| CH-4 | Change History: saved views per viewer; organization defaults apart | CH-2 | **Complete 4 Oct 2026** — a viewer's view (rules, up to four named views, landing view, dashboard layout, the reviewed marker) is their own preference, validated in both halves (`netlify/lib/elogview.mjs` and its twin); it survived a reload and a fresh sign-in, and another viewer did not get it. A super admin's organization default (`adminSetEditLogDefaults`, both halves, recorded, in the restore point) reached a viewer with no view of their own and changed nobody's own view. Found and fixed: the screen's unsaved draft outlived a sign-out — it now resets when somebody else signs in |
| CH-5 | Change History: filter honesty | CH-1 | **Complete 4 Oct 2026** — Important always reads "N of M changes in <period> · K hidden by this view" with All Changes and Clear Filters beside it, and an empty Important says how many changes happened and are hidden |
| CH-6 | Change History: the dashboard | CH-1, CH-2 | **Complete 4 Oct 2026** — eight widgets (important changes, by area, by kind, members/administrators/automated, recent important, imports and bulk, followed items, published and refused), each shown, hidden and reordered and saved per viewer; every total reads changes · records · people as three numbers and opens exactly the changes it counts (all ten totals checked equal at both widths); Today, Last 7 days or Custom; Mark Reviewed is a personal marker that says it is not an approval. Repeated activity groups into one summary that opens to every original ("5 × Own preference"); three or more edits to one item group to first value and last, with every edit inside |
| CH-7 | Change History: each record in plain language; privacy in every view | CH-1 | **Complete 4 Oct 2026** — rows name the person rather than the address; an entry with no stored before says "Previous value was not recorded."; technical details stay folded; this screen's last sub-14px text raised to the floor. Found and fixed: the demo wrote a member's Compass familiarity, answers and flags into its history (put); the server never did (asMaintenance) — now neither half does, checked by count. Server cases in `ops/p5_editlog.mjs` (117 passed) |
| CH-8 | Change History arranged around the admin's tasks: the view tabs, one filter area, readable results, details on demand; Customize holds the rest (AM4-7, his fourth addendum) | CH-1–7 | **Complete 4 Oct 2026** — his order, top to bottom: the three view tabs; one filter row, the same in all three views — the search, the filter pop-up (period, who, what; the People and Resources finder's own) and one Customize button; then the results; then the details. Before, each view had its own controls: Important a period list, a line of buttons and a Customize bar above its results; All Changes two rows of search and lists; the Dashboard its own period list, a review line and an Arrange bar at its foot. Customize now holds every rule, the saved views, the display choices and — on the Dashboard — its arrangement, drawn only while it is open; Close hands focus back. The filters narrow every view the same way, on the server (both halves already took them); one period for every view once somebody picks one — until then Important and the Dashboard open on the last 7 days and All Changes on the whole log, so All Changes is still everything (CH-1). Each row at a glance: what changed and to what ("member → director"), on the left; when ("Oct 4, 10:07 PM", one line) and who, on the right; every change in full sentences, why it shows, the per-type choices and the technical detail open under it. Read as the criterion intends, with the reading recorded: the view tabs are his item 1, not a row of controls; the results open with the CH-5 sentence and its two one-tap links (All Changes, Clear Filters), so that line is the results' own. Evidence (`_xfer/overnight-20261004/ch8/`): `ch8-layout.txt`, 74/74 at 1280 and 390 — in each view the tabs, the filter area and the results in that order, one filter area, no filter control outside it, at most one row of controls above the results before Customize opens, the tabs on one line, no sideways scroll; Customize and the pop-up hand focus in and back, and Escape closes the pop-up without leaving edit mode; a chosen period follows into the next view; with a search on, the Dashboard's total equals All Changes' count and every dashboard total equals its drilldown; after filtering and clearing, All Changes counts every change it counted before. `ch8-accept.txt`, the CH-1 to CH-7 browser cases, 40/40 (their Customize helper now presses the button; no assertion changed); p5_editlog in the full check. Coverage 407 = baseline; the AM4-1 pane audit reads 0 unkeyed words on Change History, Customize open or closed. Found on the way: under 1200px the finder's pop-up is a bottom sheet, and a director's floating Edit button covered its Done at 390 with no scroll able to uncover it — Done moved to the sheet's head (the button's place itself is AD2-7). At 360px the search's placeholder is cut short (the criterion names 390, where it fits) — its words are the writing pass's (AM4-3) |
| LB-1 | Leaderboard pop-up: the trophy beside Search | — | **Complete 4 Oct 2026** — a trophy immediately to the left of Search on every page for a signed-in member, named "Leaderboard and games" (keyed). Measured against the build before it (`_xfer/overnight-20261004/lb/lb-walk.txt`): at 1280, 1024, 768, 390 and 320 it sits immediately left of Search on the same row, neither covers the other, and Search's position is unchanged to the pixel; no sideways scroll; the director's header — the most crowded real one, with Admin — at each width. Keyboard: Tab reaches it, Enter opens, Escape closes and focus returns to it; a tap opens it |
| LB-2 | Leaderboard pop-up: tabs, periods and standings | LB-1 | **Complete 4 Oct 2026** — Combined (labelled "All intranet points"), Resources (Badger Compass) and People (Who's That Badger?); This Week (default), Today, This Semester and All Time on the dates every board already uses; the period kept across tabs; the top ten and the member's own place outside them; ties by name; never coins. One ranking, not a second copy: `overallRanked` (netlify/lib/rewards.mjs) is what the full leaderboard's first 25 now read, and Resources is Compass's own `leadersOf` with each member's "Show me on the Compass leaderboard" choice — the only visibility setting either game has. Names and points only, never an address. A new read, `leaderboardPop`, both halves. The same award once in Combined and once in its game's tab: the suite (`ops/suite_peoplequiz.mjs`, on the real function) and the Mock (`lb-mock-once.txt`, 6/6). Read recorded: the Resources mode filter for resource learning and Find That Building! appears when Find That Building! exists (FTB-1–3); until then it would offer one choice |
| LB-3 | Leaderboard pop-up: the play buttons | LB-1, BC-10 | **Complete 4 Oct 2026** — Play Who's That Badger?, Play Badger Compass and View Full Leaderboard (#/quiz); each game's door says Continue when a saved round exists, and a door is not shown while its game is switched off; the game opens through the same launcher every door uses (AM4-6), so the member's pop-up or page choice holds; the leaderboard pop-up closes before the game opens — one dialog at a time. Find That Building! has no door until it exists. Opening the pop-up earns nothing and records nothing: the change history and the member's ledger read the same before and after, in the demo walk and in the suite |
| LB-4 | Leaderboard pop-up: the invitation glow | LB-1 | **Complete 4 Oct 2026** — read recorded: the relevant invitation is the weekly one — Who's That Badger? on, not played this week, this week's invitation not answered — shown as a small red dot on the trophy, with one brief, gentle pulse per visit before it. No pulse under reduced motion or the game's own animation-off setting; nothing while a pop-up, the weekly invitation, an auto-open pop-up or edit mode is up, while somebody types in a field, or on a support desk; opening the pop-up dismisses it for the week. The dismissal is kept in this browser only — a saved preference would write a change-history row, and LB-3 says opening the pop-up records nothing. Walk 13/13 (`lb-glow.txt`) |
| WTB-33 | Who's That Badger?: Connect the Badgers | BC-10 | **Complete 5 Oct 2026 (BATCH-41):** re-verified first — no format of this kind existed. Three or four faces, each connected to ONE name, directorate or role: choose a face, then its answer (or the answer, then the face); every control is a button, so the keyboard does the same (Choice: no drag — the buttons are the equal list alternative the shared rules ask for). A name belongs to one face; the server refuses names that are not exactly the faces shown, an answer missing for a face, or the player's own face (`markGame`, netlify/actions/peoplequiz.mjs; `mockPqMark`, app.js). One point per face; connect and sort carry no subject, so several faces are never several recognition successes (names learned unchanged, suite). Stored as `connect:<facet>`, so no daily-challenge, relay or badge count reads it as one of its own. |
| WTB-34 | Who's That Badger?: Build the Match | BC-10 | **Complete 5 Oct 2026 (BATCH-41):** one face — one name, one directorate, one role where the roster has one, and every SPILL role they hold (choose all that apply). Two roles: both for full marks, one for part (suite: 120 of 150, then 150). The SPILL row always shows all four answers and the server refuses one that holds only the person's roles, so choosing everything is never full marks (90 of 150). One face named in full counts once toward names learned, as a face-to-text name question does. |
| WTB-35 | Who's That Badger?: Sort the Squad | BC-10 | **Complete 5 Oct 2026 (BATCH-41):** four or five faces into two or three directorate, role or SPILL groups; a person may belong to several SPILL groups. Placing someone in every group they belong to earns full credit (100 of 100); everyone everywhere is never full (40 of 100); a face in none of the groups shown is refused. No ordering exercise. |
| WTB-36 | Who's That Badger?: Badger Relay | WTB-33–35 | **Complete 5 Oct 2026 (BATCH-41):** Badger Relay, a five-leg round (name a face, make a match, roles, name another, one more match) drawn from the kinds the member has on; no marking of its own. All four formats are in Choose a Mode (`g:connect`, `g:build`, `g:sort`, `g:relay`) and in the usual round, and each has its own switch in Settings › Game Formats (`pqFmts`, a stated preference): switched off, it leaves the chooser and the usual round (walk b41: five rounds with none), switched on it turns up. Points go to the game's own boards; recognition counts only one face named in full. A game format is never a weekly-relay stage answer (server refuses). Hints and Second Chance are not offered and an item sent with one stays unconsumed. |
| FTB-1 | Find That Building!: the reviewed building records | BC-10 | **Complete 5 Oct 2026 (BATCH-42), approval his step:** re-verified first — no building records existed. 40 student-facing buildings, each read from the university's own building directory through its public API (maps.wisc.edu, read 5 Oct 2026): official name, building number, street address, the other names the same official record gives, two evidence links, the verification date, and the footprint in the offline campus map that the university's own map point falls inside — inside exactly one footprint, claimed by no other record (repo/modules/compass-buildings.json; the research script is ops/compass_buildings_research.mjs). Choice: a building whose point fell outside every footprint, or whose official record flags its outline, was left out rather than guessed (Ingraham Hall, Microbial Sciences, Carillon Tower, Health Sciences Learning Center; Agricultural Hall, Rennebohm Hall). No photos. Every record ships as a draft and joins the Compass location records (same approval, same evidence hash, same "approve the record first" rule — derive-builtin-compass.mjs); Recognition lists each as "Building — {name}". suite_compass re-derives every footprint match itself. |
| FTB-2 | Find That Building!: the mode on the campus map | FTB-1 | **Complete 5 Oct 2026 (BATCH-42):** Find That Building! is Compass mode `t:buildings`, in Choose a Mode and behind a door in the leaderboard pop-up. ops/compass_buildings.mjs writes 119 questions from the records into the bank (stamped like every other): find it on the map (four numbered footprints at least 90 m apart; the List names each by its street address, never its name, so both views ask the same thing and pay the same), name the highlighted footprint, which building is at an address, and one alternate-name question where the official other name shares no word with the name (College Library). Choice: a building whose name is its address (333 East Campus Mall) gets no find or address question and is never a wrong choice in either — the suite caught that its List would have answered itself. Zoom and move never answer; the whole footprint and a 40 m circle are the target; no label names a building; never geolocation. Also fixed for every map question: the map is fetched when a map question needs it (it was fetched only for the Resources page, so a map question opened elsewhere showed only the List), Enter on a footprint no longer chooses and checks in one keystroke, and the "tap a building" tip is not shown on a highlighted-building question. |
| FTB-3 | Find That Building!: scoring, evidence and standings | FTB-2, LB-2 | **Complete 5 Oct 2026 (BATCH-42):** shared points and coins through the same claim, day allowance and boosts as every Compass answer, paid once per building and kind a day; the ledger source is `compass-building`, so the Compass standings filter to Find That Building! alone (All of Compass · Find That Building!) and the overall board's Compass family still counts it. A building answer carries no resource and its own objective, so it never moves resource progress, and Compass never touches Who's That Badger? (suite: progress, recognition and names learned unchanged; points and coins rose by exactly what was paid). |

# HIS SECOND ADDENDUM OF 4 OCTOBER 2026 (15:54) — LIGHTHOUSE, AGENDAS, BADGES, EVENTS, RESOURCES, START OF YEAR

**Source:** `_xfer/overnight-20261004/addendum-2-20261004.md`, approved by Nicholas on 4 Oct 2026, with its evidence in
`_xfer/overnight-20261004/addendum2/`: one Lighthouse run (`lighthouse-signin-20261004-1520.html` and `.json`) and two
screenshots copied from macOS temporary files at 15:57, both present (`codex-clipboard-35af36e4-….png`, the Edit
button; `codex-clipboard-d8046987-….png`, the Resources filter panel). Built after the first addendum's scope, published
in checked batches under `brief.md`'s push conditions. **The four historical shoutouts are confirmed in the live
database by Nicholas; they are not re-imported and not queued.**

**Claim labels used below:** REPORT (the Lighthouse run) · SCREENSHOT · SOURCE (read in the code, not yet reproduced) ·
REPRODUCED (seen happen, with the command or the walk named).

| ID | Item | Depends on | Status |
|---|---|---|---|
| LH-1 | Sign-in: the largest image paints late (LCP 4.9 s) and images carry no size | — | **Open — partly built 5 Oct 2026 (BATCH-43); the LCP part is a large job:** every image on the sign-in page carries its own size (`unsized-images` 0 → passes), the landmark is fetched first among the images (`fetchpriority`), and the page head preloads modules/registry.json, which boot() otherwise asked for only after app.js had run. Measured with Lighthouse 9.6.8 (the version Netlify's plugin runs), mobile, on two local builds of the same commit with and without BATCH-43, twice each (scratchpad lh/local-*.json, copied to _xfer/overnight-20261004/b43/): LCP 8.1 / 7.9 s → 7.9 / 7.8 s — no material fall, and that is the finding: nothing on the sign-in page can be drawn before app.js (1.3 MB once minified) has been evaluated, so the LCP falls only when the sign-in draws from a small script of its own, which means splitting app.js, one 59,000-line closure. The page is unchanged to the pixel at 1280, 800, 768 and 390 (before/after screenshots compared). |
| LH-2 | Sign-in: JavaScript that loads before it is needed (unused ≈345 KiB, unminified ≈83 KiB, overlapping) | — | **Complete 5 Oct 2026 (BATCH-43):** every published script but config.js is minified by esbuild in the build (top-level names kept, so the scripts still share their globals) with a source map beside it (LH-4). Measured with Lighthouse 9.6.8 (the version Netlify's plugin runs), mobile, on two local builds of the same commit with and without BATCH-43, twice each (scratchpad lh/local-*.json, copied to _xfer/overnight-20261004/b43/): `unminified-javascript` 104 KiB → passes; `unused-javascript` 476 → 374 KiB (the same bytes, smaller — not a second saving); total weight 960 → 868 KiB. Choice — nothing deferred: each first-load script is read at boot by app.js or the shell, so deferring one needs a loader or app.js split, the large job LH-1 names. esbuild is a `dependency` so Netlify's install has it. |
| LH-3 | Sign-in: CSS the screen does not use (≈55 KiB), without losing any style needed after sign-in | LH-2 | **Complete 5 Oct 2026 (BATCH-43) — not split, and why:** `unused-css-rules` measured 67 KiB on the sign-in page (64 KiB live). intranet.css serves every route, and nothing here can prove which of its rules a given route needs at every width and state, so a split could lose a style a signed-in screen needs — the condition this item sets. The sheet already loads without holding up the first paint (the `media="print"` swap), so what is left is bytes, not paint time. Not minified either: its cascade relies on declaration order and on duplicate declarations the design skill names. |
| LH-4 | Sign-in: meta description and source maps | LH-2 | **Complete 5 Oct 2026 (BATCH-43):** a meta description in the package's own words (`meta-description` 0 → passes; SEO 0.85 → 0.92), and a source map beside every minified script whose source is the comment-stripped published text (`valid-source-maps` 0 → passes). The build's leak audit reads every map and is clean; the only comment a published script keeps is its last line naming its own map. **Amendment 11 §0 follow-up (BATCH-44):** on the live page Lighthouse timed out fetching app.js's 3.4 MB map (served uncompressed, 7.5 s); the map now carries no copy of the source (1.4 MB) and names `app.src.js`, published beside it, and maps are served as JSON so Netlify compresses them; `/favicon.ico` (a 404 and the page's one console error) now ships. *Superseded in part 25 Oct 2026 (XSEC-2): the maps and readable copies left `public/` for a private folder and no script names a map; `valid-source-maps` passes → fails, weight 0, Best Practices unchanged (measured that day).* |
| LH-5 | Installable app: manifest, icons, theme colour, splash; a service worker only if it can be made safe | — | **Complete 5 Oct 2026 (BATCH-43):** repo/manifest.webmanifest (name, short name Connect, cream ground, brand-red theme) and icons made from the design system's cream hand on brand red (192, 512 and a maskable 512, plus a 180 apple-touch icon), with `theme-color` and the touch icon in the page head. Measured with Lighthouse 9.6.8 (the version Netlify's plugin runs), mobile, on two local builds of the same commit with and without BATCH-43, twice each (scratchpad lh/local-*.json, copied to _xfer/overnight-20261004/b43/): `installable-manifest`, `themed-omnibox`, `maskable-icon`, `apple-touch-icon` and `splash-screen` 0 → pass; installable-app 0.3 → 0.9. Choice — NO SERVICE WORKER: the site's screens are built from member data served by /api, versioned assets are already cached as immutable, and no offline use was asked for; a worker would add a cache that has to be proven to hold nothing of anybody's, for no gain. Signing out: measured on a phone-sized screen — the session, the remember-me token and the cookie were already gone; the conveniences keyed to the member's address (leaderboard tab and glow, a round in progress, events last seen, the edit layer's wording map) now go too on a sign-out the member chooses. One thing stays by design: an unsaved edit parked when a session ended, which the site tells the member remains on this computer. |
| LH-6 | Content Security Policy: from report-only towards enforced | — | ~~Proposed 16 Oct 2026 — enforce as is; his choice~~ **Ruled 24 Oct 2026: enforce it as is (a)** — open: a fresh enforced walk, then the three-part change; ships with a later publish |
| LH-7 | The report's manual accessibility and browser checks, kept apart from failures | — | **Complete 5 Oct 2026 (BATCH-43):** the report's fourteen manual checks, walked on the sign-in page at 1280 and 390 (probe in _xfer/overnight-20261004/b43/): `custom-controls-labels` passed · `custom-controls-roles` passed (every control is a native element) · `focus-traps` passed · `focusable-controls` passed (skip link, More About Signing In, email, password, show password, keep me signed in, Sign In, Privacy, Terms & Accessibility) · `interactive-element-affordance` passed · `logical-tab-order` **failed at 390, fixed:** on a phone the form is drawn first but the panel came first in source, so Tab went to "More About Signing In" at the bottom before the email field at the top; the form is now first in source and the wide layout places the panel by grid, pixel-identical at 1280, 800, 768 and 390 · `visual-order-follows-dom` same, fixed · `managed-focus` passed (a failed sign-in is announced in a live region) · `offscreen-content-hidden` passed (only the skip link, by design) · `use-landmarks` passed (header, nav, main, footer) · `pwa-each-page-has-url` passed · `pwa-page-transitions` passed · `pwa-cross-browser` not applicable here (only Chromium is installed; a gap, not a pass) · `structured-data` not applicable (none on the page). |
| AD2-2 | No location given reads "Student Mental Health Hub", not "Place to be confirmed" | — | **Complete 5 Oct 2026** — one helper in `repo/assets/js/pages/events.js` (`evPlace`, key `ev:place-default`) draws "Student Mental Health Hub" wherever a member sees a place and none was given: the event card, the month grid, the weekly hero card, the agenda (meetings and events), the weekly meeting's pop-up and the event's; the calendar file (`app.js`, LOCATION) reads the same key. "Place to be confirmed" is gone from the code. Never stored: an entered place, room or online detail is kept as entered, nothing is invented, and admin lists still show what is stored. Server and Mock: neither draws a place — the server already refuses an event saved without one ("Add a location.") and keeps a weekly meeting's blank `where` as blank, so the default lives in the one place places are drawn. Walk 18/18 at 1280 and 390 (`_xfer/overnight-20261004/ad2/ad2-walk.txt`): a meeting with no place shows the default on its hero card and in its pop-up, an event shows its own (Student Activity Center…), "Place to be confirmed" appears nowhere |
| AD2-3 | Open Agenda on every weekly meeting, from that meeting's own link | — | **Complete 5 Oct 2026** — one helper, `agendaLink(w)` in `repo/assets/js/pages/events.js`, draws Open Agenda on every weekly card and in the meeting's own pop-up (opened from the month grid, the agenda and the list): the meeting's own link when it holds one, otherwise the site's saved Agendas link (links registry `agenda`) — the reading recorded above; only an https address is ever drawn as a link. With no link a member sees nothing; a director sees "No agenda link set." and "Set It in Weekly Meetings" (`#/admin/eventweekly`). The meeting editor gains an "Agenda link" field; the rule — an https address or nothing — is in the editor, the server's `adminSaveWeeklyMeeting` and the Mock, in one sentence: "Unable to Save. An agenda link must begin with https://." FOUND AND FIXED on the way: the site's saved link never reached a cold arrival on Events — `#/events` is router-owned, so `route()`'s data gate, and the events branch IA-L3 wrote into it on 3 Sep, never ran; on the live site the button came and went with the route somebody arrived by, which the demo (every file built in) could not show. The page now asks the host (`linksReady`) once the meetings are in. Home and the area pages draw no weekly meeting (searched), so the entry points are the Events weekly cards and the meeting's pop-up. Walks: demo 28/28 at 1280 and 390 (`_xfer/overnight-20261004/ad23/ad23-walk-demo.txt`) and the rig 14/14 (`ad23-walk-rig.txt`) — the server's two refusals, each card's own link against the site's, the director's note, the member's nothing. The old key `ev:wk:agendas` ("Open Agendas") is retired, so an override of it, if one exists, no longer shows |
| AD2-4 | Remove "It records completions and is not a certification." | — | **Complete 5 Oct 2026** — the Learning Trail rule reads "Complete {t} different verified trainings." and nothing more (walk: "Complete 1 / 3 / 5 different verified trainings.", 1280 and 390). The live database could not be read from here for a saved override of the old wording, so the rule moved to a new key (`app:rw:b-learning-rule-2`): an override of the old key, if one exists, can no longer bring the sentence back. The one other "not a certification" sentence on the site is Compass's "It is not a certification or clinical training.", a different statement, kept |
| AD2-5 | Adding a badge is a four-step wizard | — | **Complete 5 Oct 2026** — "Add a Badge" is now the Badges pane's primary action (`rcaBadgeWizard` in `repo/assets/js/app.js`), four steps on the shared wizard: Details (name, description, category) · Appearance (icon, image address, the badge drawn as it will look) · Earning (earned by and its number, awarded, coin price, available) · Review. Every field the table row holds, and nothing it does not. It creates one badge through the same `adminSaveBadges` the table uses, with one row, so no other badge is touched; Review runs the server's own check first — a name already taken, an image that is not https or does not load — so Finish is refused there, in place, with the server's words ("A badge called … already exists."), never after the dialog has closed. Back and the step rail keep every answer; Cancel leaves nothing behind; creating stays apart from awarding (Award a Badge is its own button). The table stays as "Add or Edit Badges" for many at once and for importing a file. The preview is repainted in place in a box of fixed height: an early build redrew the step when a field was left, the footer moved under the pointer and Next did nothing — found by the walk, fixed before commit. Walk 41/41 at 1280, at 390 and by keyboard (`_xfer/overnight-20261004/ad25/ad25-walk.txt`): each step's refusal in the approved shape, answers kept after Back, exactly one badge created with every field as entered, a duplicate name refused at Review with nothing written |
| AD2-6 | Past events hidden by default in Admin › Events › Events | CONF-14 | **Complete 5 Oct 2026** — the walk confirmed the gap: the members' list and the Agenda already hid past events and `allEventsTable()` drew every one. It now opens on today and later, Chicago time, by the members' own rule (`isPast()`: the end date, else the date, before today); "Show Past Events" in the bar lists the rest in their own section above under "Past Events", with "Coming Up" below — the Agenda's control and words, its own keys (`ev:all-events-table:*`) — and reads "Hide Past Events" once pressed. The control appears only when a past event exists; nothing is removed; the find box searches what is shown, and with past hidden an empty search reads "No upcoming event matches." rather than a false "Nothing matches." CONF-14's members' grouping untouched. Walk 24/24 at 1280 and 390 (`_xfer/overnight-20261004/ad26/ad26-walk.txt`): opens with 8 rows and none past; pressed, 4 past in their own section, 8 coming up; a search for "Supporter" finds the past "Student Supporter Training"; all 12 records drawn; no page errors |
| AD2-7 | The floating Edit button gets a deliberate, stable place | AD4OCT-1 | **Built 5 Oct 2026 (AM6-1)** — his ruling of 5 Oct, 07:45 (resume-20261005 §3) replaced his 07:30 answer (header, beside Search) and the hold: a floating launcher fixed to the bottom-right corner of the viewport. REPRODUCED first: after any pop-up it had moved into closed, the launcher stayed docked — static after the footer (his screenshot), or absolute near the top after the event pop-up — and the editor's bar, closed with a pop-up while editing, came back at the end of the document; the 4 Oct measurement had called it stable because its pop-up never opened. See the item's section for the cause, the fix and the evidence
| AD2-8 | A Topic control in the Resources filter panel, in step with the topic rail | — | **Complete 5 Oct 2026** — a Topic drop-down heads the filter panel (`findTopicHTML` in `repo/assets/js/app.js`): one labelled control, as the panel's own note asked, not a sixth group of chips — All Topics and the rail's sixteen, in the rail's order. It is the rail's own selection (`FIND.need`), not a second filter: choosing in the panel repaints in place so the panel stays open, names the topic in the address and scrolls the rail to it; choosing on the rail sets the panel; Clear All clears both; and a page drawn on a topic (a rail chip, a link, Back) now shows that topic on the rail instead of the rail's start. Walk 22/22 at 1280 and 390 (`_xfer/overnight-20261004/ad28/ad28-walk.txt`): the panel's 16 topics and All Topics; a panel choice presses the rail chip and brings it into view; the same count as the rail (12 of 13); Clear All clears both; no horizontal scroll |
| AD2-9 | Start of Year covers the whole intranet; the companion sheets round-trip | WIZ-2, MR-1–5 | **Complete 5 Oct 2026 (BATCH-44):** REPRODUCED first — the four companion tabs were downloaded and never sent (`soyImportBody` posted only `csv`). Now their headers are remembered at download, read back by header on upload (Weekly Meetings and Peer Support Groups come back as one group, the one `weeklyCsv`), sent with the events sheet, and counted in the review from the importer's own diffs; a missing tab is not sent, which the importer reads as "leave that list alone". The audit found three more faults in the same flow and fixed them in both halves: an untouched training sheet read "5 updated" and applying it pinned the built-ins' own words into the plan and stripped a formatted note (now each field is compared with what the sheet showed and only changed fields are written); a refused contacts row was counted as removed, so applying deleted a stored contact (refused rows now go back to the save as stored, the shipped c14 with no need reads unchanged, and a stored row keeps the label and note the sheet does not carry); an area with only unchanged rows was ticked and its importer answered "Nothing to save.", so a whole untouched year file always stopped at "Links was refused" (now only areas with real changes are ticked), and an area applied with refused rows was marked done (now it says how many rows were refused and is not marked done). suite_lists 237/0 (+6 cases); round-trip walk on a local copy of the real server 10/0 (edit on each companion tab in the review, saved, survives a reload; a file without the tabs changes nothing; a partly refused sheet is not marked done). Coverage matrix below. Known gap, recorded not built: the demo's events importer has never taken the companion sheets (the server has since EVW-2/EVW-4), so the demo cannot show this round trip. |

## LH-1 · Sign-in: the largest image paints late

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**Partly built in ca0c151 (published)** — sized images and the preloaded registry landed there. **What stays open, in that commit's own words:** LCP does not materially fall (8.1/7.9 → 7.9/7.8 s in its Lighthouse runs), because nothing on the sign-in page can draw before `app.js` is evaluated; an `app.js` split is the remaining work, and it is a large job.

### Lane
CAREFUL.

# HIS FOURTH ADDENDUM OF 4 OCTOBER 2026 (17:42) — EDITABILITY, EDIT MODE, THE TWO QUIZZES, CHANGE HISTORY, THE WRITING PASS

**Source:** `_xfer/overnight-20261004/addendum-4-20261004.md`, approved by Nicholas on 4 Oct 2026. **The goal of the
whole addendum:** make the intranet easier to understand and use without removing any feature. Current work, completed
features and earlier decisions are kept. **Order:** AM4-1 and AM4-2 first (urgent), published as their own checked
batch · then AM4-4, AM4-5, AM4-6 and AM4-8, **before** WTB-33–36, the rest of BC-12, LB-3 and FTB, so new formats are
built into the new layout · then AM4-7 (as CH-8) · then the rest of the queue in its existing order · AM4-3 **last**,
after the interface and tutorial wording is final (if the run must stop early, the export is produced anyway from
whatever is final, with what is still missing named).

| ID | Item | Depends on | Status |
|---|---|---|---|
| AM4-1 | Missing editable text: every pop-up and dialog, every kind of text, every state — extends AD4OCT-2 and AD4OCT-2b | AD4OCT-2 | **Complete 4 Oct 2026** — cause: the two games drew their words through `edt()`/`edf()`, which read a saved edit and stamp no element (615 and 119 calls against one `edb`), and nothing re-applied saved wording or re-armed the editor inside a pop-up after it drew — the page's watcher covers `#view` only. Now: 177 game call sites draw stamped words; a tracer in `edt()`/`edf()` puts the REAL key on words a pop-up draws through a helper (settings switches, shop and mode cards) — exact, unambiguous matches only, inside pop-ups only, so no page's position key moves; and one watcher re-applies saved wording and re-arms the editor whenever any pop-up opens or redraws, before it paints. Audit with a browser in every state: Compass start, rules, settings, each round step and results, and Who's That Badger? tour, start, settings, shop, question and after Check — 0 interface words without a key. What remains is content by this item's rule (the bank's questions, options and explanations; the catalog's resource cards; member names) and three composite tables reached from Hidden text (the rules entries, the earn amounts, "Each event once"). The two admin screens the addendum names, Recognition › Badger Compass and Change History (with Customize open), read 0 words without a key after the section breadcrumb took the side rail's key for the same name and the Compass status line was stamped. Walk (`_xfer/overnight-20261004/am4-walks/`): seven game states and two admin dialogs (Recognition › Challenges' new challenge, Badges & Styles' badge dialog), each edited in place, saved for everyone, closed, reopened and reloaded, the edit shown where it was made and nowhere else; with the switched-off-word check and no page errors, 56/56 (`edit-walk-all.txt`). Compass has no shop of its own yet (BC-12.13); the shop walked is the one both games share. Coverage gate: now reads compass.mjs, newsletters.mjs (its seven import refusals keyed), usage.mjs and module-skills.js (a key map counts as a wrapper) — listing 407 = baseline. Shared wording: 209 keys drawn from more than one place, listed in `_xfer/overnight-20261004/shared-wording-20261004.tsv`; the editor marks each "Shared · N places" in its toolbar and tooltip. Found and fixed on the way: a word on a switched-off button (a quiz's Check before an answer) could be seen and not edited — the finder now lists it; a word inside a `<label>` lost its caret to the label's field. AD4OCT-2b closed here. Not keyed: the editor's own toolbar words (186 in editor.js) — the editing tool's own interface, left for his decision |
| AM4-2 | Edit mode can never strand anyone: the editor's lifecycle fixed once, at its source — extends AD4OCT-1, AD4OCT-10, AD4OCT-11 and AD2-7 | AD4OCT-1, AD4OCT-10, AD4OCT-11 | **Complete 4 Oct 2026, except two criteria that belong to other items** — measured first with a browser driving every way out of the quiz and event pop-ups in edit mode: 27 of 142 checks failed — focus left on the page body after every exit and after pressing Edit inside a pop-up; the editor's toolbar left inside the closed pop-up; a pop-up opened while editing never armed, so typing in it counted for nothing and leaving lost it without a question; and Escape both closed the pop-up and asked to leave edit mode, drawing the question inside the pop-up that was closing. Fixed once, in the editor's host: Escape is answered by the top layer (the pop-up closes, edit mode carries on); one watcher handles a pop-up going by any door — closed or removed outright — closing a toolbar drawn inside it, moving the editor's question to the next layer, putting back the save bar and an open question if the pop-up was removed with them inside, unpinning the page, and landing focus on something visible (inside the next pop-up; else the control that opened it, or its redrawn twin; else the page heading); focus also stays inside a pop-up when Edit or Done is pressed there; and a once-armed button no longer opens a toolbar after edit mode ends. After: the same matrix 244/244; the editing gate 185/185, with 107 new checks — eight exits on the quiz pop-up (the X, a click outside, Escape, Back, a followed link, the editor's own question, its Hidden text panel, Done), clean and with unsaved work, three on the event pop-up opened while editing, and a followed link with navigation allowed. Calibrated per fix against broken builds: focus repair removed → 9 focus checks fail; pop-up re-arm removed → 8 typing-counts and not-lost checks fail; the old Escape order → the 3 Escape checks fail (`_xfer/overnight-20261004/am4-walks/`). Switching between pop-up and full-page play joined the gate with AM4-6 (195/195). Not here: AD2-7's walk of the floating Edit button's place stays with AD2-7 |
| AM4-3 | A writing pass over the wording Claude wrote, then one copy-review workbook and CSV with a checked round trip | AM4-1, AM4-4, AM4-8 and every interface item before it | **Complete 5 Oct 2026** — PART 1, the writing pass: provenance from git — 994 keys new since the run began (5777e1e); 558 of them were existing wording that only gained a key (left), 318 were worded by Claude in this run's commits; of those, 9 quote his briefs (left) and 69 are quoted by a queue criterion or a test (left). 14 revised under `bss-intranet-copy`: "you can" ×3 (two drag tips, the private-experience line), an unclear map tip, the map failure in the error shape, one wording for a member's place on both boards ("Your place"), sentence case in "Flagged. Thank you.", the Change History widget title in CH-6's own words, and Withdraw/Withdrawn → Hide/Hidden on the Compass review screens and its member message (his 11 Aug 2026 ruling: every Withdraw a person reads becomes Hide; the stored value stays). One revision reverted: "Would show N more and hide M of the last 7 days' events." is his (first addendum). LIVE OVERRIDES: the site's read of them (`overrides`) is a signed-in action, which this run cannot make, so no row was checked against one; the workbook says so once, and nothing was read from the database. PART 2: `tools/export_copy_review.py --pack` writes `Intranet-Copy-Review-<date>.xlsx` (Read me, one tab per area, the question bank last, marked content) and the matching `.csv` — 15,146 rows: every scanned script, plus the Skills Guide's own 34 words (missing until now), the module files, the server's 327 messages (absent until now: the export still read the retired Code.gs) and the bank's 3,406 wording fields; the columns as specified, review effort per area as straightforward and complicated rows. `tools/import_copy_review.py` reads the workbook or the CSV, writes a review and nothing else unless `--apply`, and refuses by tab and row a changed placeholder, a line break in one-line text, a value that is no longer a telephone number, email, colour, link or version, HTML left unclosed, org-provided text, wording that moved since the export, or two final wordings for one key; a bank row is held, not written (a Compass approval is tied to the question's evidence, not its wording); a server message is written in both halves or refused when they differ. DEFECT FIXED: the import compared the scanner's UTF-16 offsets with Python's indices and so refused 3,420 of app.js's 4,282 strings — every one after its first emoji; now 4,282/4,282, and events.js 511/511. ACCEPT, in a scratch copy (`_xfer/overnight-20261004/copy-review/acceptance/`): three rows changed — plain `app:lb:empty`, placeholder `app:lb:me-rank`, shared `app:ev:all-events-table:find-an-event` (2 places) — the review listed exactly those three by tab and row; `--apply` wrote 4 places and a diff of the tree shows only those strings and the generated copy index; a dropped {of} was refused: "tab “Badger Compass”, row 4 … drops {of}"; a server message changed in `netlify/actions/compass.mjs` and both Mock twins; the CSV route round-trips a cell guarded against formula reading. |
| AM4-4 | Simplify both quizzes without losing a feature: a feature inventory first, then six separate stages | AM4-1, AM4-2 | **Extended by AM8-1 and AM8-5 (every mode its own choice, inside the existing start screens) — amendment 8, 5 Oct 2026; open.** **Complete 4 Oct 2026** — the inventory of both games was written before any layout changed and is in this item's section; re-walked after the change in the browser, 74 of 74 reachable, each with its path (two conditional, named). Each stage now has one primary action: the quiz's start screen had two (Play 10 and the week's mode) and three with a round open, and its shop had a primary Buy, Use or Send on every card — now Play 10 (or Resume), Quick Practice, Play Again, Check, Next, and the shop's Confirm. The pop-up says which stage it shows (`data-stage`); while somebody answers, the wallet steps aside — it is on every other stage, and each answer's points and coins show in its verdict. Detail on demand is How It Works, one press from the question, and a pick survives going there and back (measured before and after). Server and Mock parity 0 P0/P1; `ops/suite_compass.mjs` 126/0 and `ops/suite_peoplequiz.mjs` 235/0 on the real function. Nothing removed |
| AM4-5 | Less scrolling during play: question, answers, Check and feedback in view on ordinary desktop questions | AM4-4 | **Defect found and fixed 5 Oct 2026 (BATCH-22):** at desktop width, while a question was showing, the bar floated beside the question's chips sat under the question's box (`.pq-q` is `position:relative`, which paints over a float), so none of its buttons could be pressed with a pointer — Who's That Badger?'s six (Play, Leaderboard, Shop, Earn, Settings, How It Works) and Badger Compass's five; phones were unaffected. Live since this item shipped. Measured by `elementFromPoint` at each button's centre (`bar_hit.mjs`, `bar_hit_wtb.mjs`): every button covered on the published tree, every button reachable after the bar was raised (`position:relative; z-index:1`), both games, 1280 and 390. Evidence in `_xfer/overnight-20261004/b22/`. Earlier: **Complete 4 Oct 2026** — measured in the browser for one question of each format (`am4-walks/scroll-before.txt`, `scroll-after.txt`), scroll needed to reach Check, before → after: at 1280 × 800 the quiz's six-face question 147 → 0, Compass's pick-one 2 → 0 and its feedback and Next 21 → 0, every other quiz format 0 → 0 with the feedback in view; at 1440 × 900 the three-detail match 132 → 0 and every format 0 with feedback. Maps and matching boards use the space: the map beside its answers instead of above them, 621 → 103 at 1280 and → 11 at 1440; the matching board 120 → 70 at 1280 and → 0 at 1440, most of what remains being the first-time tip AM4-8 keeps. At 390 px and 200 % zoom the question scrolls, as the brief allows. How: the wallet off the answering stage, the view buttons beside the question's chips, six faces in one row, a photo's details beside it, the instruction and its tools on one line, the explanation inside the verdict, Next on the row it follows. No text smaller, nothing clipped or hidden, no nested scrolling, the primary actions where they were. Keyboard throughout: answer, Check and Next from the keyboard in both games, pop-up and page, multi-part questions included (`keyboard.txt`: 17/17 in five runs, four of them meeting a multi-part question, and the multi-part walk 3/3) |
| AM4-6 | Full-page play alongside the pop-up, one game underneath — relates to LB-3 | AM4-4 | **Complete 4 Oct 2026** — #/play/badger and #/play/compass draw the game as a page; Open Full Page and Open as Pop-up sit in the game's header; pop-up play stays. One game underneath: the page is the same `<dialog>` the pop-up uses, opened in the page instead of over it (appDialog's `asPage`), so logic, content, settings and the saved round are literally the same. Switching continues at the same question; the member's choice is a stated preference (`playAs`, set only by pressing the switch) and every door into either game honours it — LB-3's play buttons call the same launcher when they are built. On a desktop the page gives the wallet and the named views a sidebar. Acceptance on the real function (`am4-walks/full-page-acceptance.txt`, 12/12): part of a round in the pop-up with a Badger Boost used, Open Full Page, more answers, a refresh and Resume, Back, the remembered presentation, the round finished — ten answers each accepted exactly once in ten requests, none refused; the boost used once and the item count down by exactly one; the wallet moved by exactly what the answers paid. Demo walk 14/14; render and skeleton gates clean on both routes (the skeleton exemption gives its reason); the editing gate's switch cases 10/10 |
| AM4-7 | Change History rearranged around the admin's tasks — built as CH-8, extending CH-1–7 | CH-1–7 | **Complete 4 Oct 2026** — built as CH-8; see its row |
| AM4-8 | A short, optional Badger Compass tutorial under How to play | AM4-1, AM4-2, AM4-4 | **Complete 4 Oct 2026** — How It Works › Try a Practice Round: four steps — say how well you know a real catalog resource (New to Me is a fine answer), meet its card before any question, see that the experience question can be skipped, answer one practice question — then the game's own lines on points and coins beside the one on progress, so game rewards and learning progress read as two things. Skip at every step; How It Works starts it again, and starting it brings back the map, matching and ordering tips, which show the first time each control appears. Built and marked in the browser: nothing is sent. On the real function (`am4-walks/tutorial-acceptance.txt`, 4/4): zero requests during a full run, and the ledger and attempt record identical before and after — no reward, no mastery evidence. Demo walk 30/30 at 1280 and 390, skip, replay, and edit mode with it open (its words keyed and editable; leaving strands nobody). Wrong answers avoid crisis, recovery and therapy services, the care the bank's drafts take |

# HIS RESUME OF 5 OCTOBER 2026 (07:45) — THE EDIT LAUNCHER, THE LEADERBOARD, RECOGNITION WIZARDS

**Source:** `_xfer/overnight-20261004/resume-20261005.md`, Nicholas's continuation of the overnight run, approved by him
on 5 Oct 2026, with `answers-20261005.md` (his answers to the run's end-of-run questions, the same morning) and
`addendum-5b-20261005.md` (Org Chart, re-sent; replaces addendum 5). The run's brief and addenda 1–4 still hold where
this does not replace them. **Order he gave:** reconcile the recovered Compass sources, then the Edit launcher first,
then the leaderboard, then Recognition's wizards, then the rest of the scope — the morning answers and ORG-1 to ORG-8 —
in checked batches. **Recognition is the area he chose for wizards** (§5), so this item set carries several wizards in
checked batches rather than the one-wizard-per-release default in `bss-intranet-wizards`.

| ID | Item | Depends on | Status |
|---|---|---|---|
| AM6-1 | The Edit launcher fixed to the bottom-right corner of the viewport on every page — is AD2-7 | AD4OCT-1, AM4-2 | **Built 5 Oct 2026** — see AD2-7 **Amendment 11, 5 Oct 2026:** AM11-11 keeps the Edit launcher fixed at the bottom right of the viewport, by his latest ruling. |
| AM6-2 | The leaderboard redesigned for clarity and identity; default Combined / All time — extends LB-1 to LB-4 | LB-1–4 | **Complete 5 Oct 2026** — one board in two sizes: the pop-up beside Search and the page at #/quiz are both drawn by `lbPaint()` in `repo/assets/js/app.js` (before, the pop-up's three tabs led to a page of different boards). In order: the title on the red trophy tile · Combined, Resources and People as an underlined tab row with icons (arrow keys, Home and End) · the period under it · what the points are · the first three on a podium with a numbered medal (gold 6.43:1, silver 7.85:1, bronze 5.52:1 against charcoal) and the rest as rows with faces · the member's own row, marked You, after a gap when outside the board · the doors to play. All Time is the default; a tab or period the member presses is remembered on this device for that member only (`bsi-lb:<member>`), so an old automatic default is never mistaken for a choice. An empty period says so and offers See All Time as a button — it never switches by itself. Ten rows in the pop-up, twenty-five on the page; Combined on the page has a From choice over every family of points but Compass's (Compass alone is the Resources tab, where its Show me choice applies); under People the page adds this week's mode board and the team goal. Faces come from the directory the browser already holds, matched by each row's `face` key (merge.mjs `digest()`, the Mock's `ovDigest()`), so the reply still names nobody by address. Server `leaderboardPop` (netlify/actions/recognition.mjs) and its Mock twin carry `n`, `source` and `face`; `leadersOf()` takes `n`. Found by the walk and fixed before commit: a viewport rule put the four periods on one line from 360px, but one line needs 358px — the pop-up's board is 347px at 375 and 332px at 360, so the track ran past the card; the tools row is now a container and the periods stay on one line only where they fit, two by two otherwise; and the page's grid had no column, so its widest content set the card's width at every phone width. Evidence (`_xfer/overnight-20261004/am62/`): suite_peoplequiz 248/0 on the real function (`suite-pq-am62b.log`), calibrated — with the default put back to This Week and the address in place of the face key, 245/3 under the right names (`suite-pq-cal.log`); walk 115/115 at 1280, 768, 390, 375, 360 and 320 with reduced motion (`am62-walk.txt`): Combined / All Time for a member who has never chosen, a chosen period across a tab change and a reload, arrows between tabs, Escape back to the trophy, an empty period kept with See All Time, ten in order, twenty-five on the page, From without Compass, the member's own place 17th after the ten, no sideways overflow, no text under 14px, every icon and control named, no coins in the standings; screenshots before (`before-*`) and after, read |
| AM6-3 | Recognition wizard: overall setup and individual feature switches | AD4OCT-12 | **Complete 5 Oct 2026** — Set Up Recognition (`rwzSetup` in `repo/assets/js/app.js`), the ✨ at the end of Features' bottom bar, super admins only. Three steps on the shared wizard: How Much — Just the Essentials (Basic), Everything, Paused (Off, everything earned kept), and Custom when the stored switches match neither preset (the server's own `customized`); Which Parts — every switch the full form has, in its groups, starting from the choice, a switch held off by one it needs marked "Needs … on." as a warning; Review — the setting, how many parts work for members and which are off, what starts and stops working, the side effects the server carries out (playful sabotage effects end; badge earning stops at today), and "Saving this awards nothing and takes nothing away." One `adminSetRewardFeatures` call, sending the preset and only the switches that differ from it (or, for Custom and Paused, only the switches the person changed), so nothing anybody else changed meanwhile is overwritten. A preset never moves Badger Compass's two switches: the settings read now names them (`dark`, both halves) rather than the browser keeping a copy. A refusal reopens the wizard on its review with the server's words and every answer kept. Found by the walk and fixed before commit: a wizard opened twice put two copies of its ids in the page (observation 406), and a refused save reopened the wizard before the first close had run, leaving the page pinned (observation 407). Evidence (`_xfer/overnight-20261004/am63/`): walk 62/62 at 1280 and 390 with keyboard — stored preset shown chosen, Cancel saves nothing, Back keeps answers, applied Everything-with-changes, every setting it does not own byte-identical in the demo's store, no ledger row, reopened values read Custom, a repeated run says nothing changes and writes nothing, a refusal reopens on the review and saves nothing, the page not left pinned; suite_peoplequiz 254/0 with six new server cases (the `dark` list; a preset and a switch in one save; amounts and economy byte-identical; a switch alone moves only itself; the title alone; no ledger row) |
| AM6-4 | Recognition wizard: earning preferences, reward limits and shop balance | AM6-3 | **Complete 5 Oct 2026** — Set Up Earning and the Shop (`rwzEarnWizard`), the ✨ at the end of the Shop Prices and Coins card's bottom bar. Reading taken: three choices, each translated into exact numbers from his starting values — Taking Part: Occasional (half), Balanced (his starting amounts), Frequent (half again), on the points and coins of shoutouts, goal updates and completions, event views, sign-up links and training; Limits: A Few (1 update, 1 completion a week), Some (his 3 and 2), Many (5 and 3); Shop: Easy to Earn (half again the coins in the games), Balanced, Save Toward a Reward (six in ten) — prices and limits not moved by the choice. Custom when the stored numbers match none. Each choice says what it means in a member's numbers ("A shoutout pays 25 points and 13 coins…", "…paid for 1 updates and 1 completions a week, 30 points at most", "…earns 22 coins a day: a coloured frame (276 coins) in about 13 days"). Then Exact Numbers — every value the two cards hold except the per-item price table and the amounts for one training, which stay in the full form and are never sent (the step says so); a blank is refused naming the field; a number outside the server's bound is shown in the review at the value that will be stored. The review names every number that changes, repeats the three examples, and says points and coins already earned stay. Saves through the cards' own actions, only what changed: `adminSetRewardSettings` then `adminSetQuizShop` (economy only), a refusal of the second saying the first was saved. The settings read now carries his starting amounts (`defaults`, both halves): the published page has no copy of them. Found by the walk: a shop save stored all twenty-eight item prices even when none was sent — fixed in both halves so only items already stored or sent are written (observation 408). Evidence (`_xfer/overnight-20261004/am64/`): walk 54/54 at 1280 and 390 with keyboard |
| AM6-5 | Recognition wizard: quiz options, question mix, featured modes and invitations | AM6-3 | **Extended by AM8-2 (a chosen mode holds; Mix It Up) — amendment 8, 5 Oct 2026; open.** **Complete 5 Oct 2026** (Compass's modes wait for BC-07) — Set Up the Games (`rwzGames`), the ✨ under Badger Compass's Settings fold in Recognition › Badger Compass. Compass Rounds: Quick Rounds (3: one known, one new, one review), Varied Practice (5: his 2 · 2 · 1), Deeper Challenges (8: 3 · 3 · 2) or Custom; the size, then two labelled sliders — Resources they know, Reviews that are due — with New resources the remainder, so the total cannot go wrong (master prompt §13), and the round written out question by question in the order it is served. Featured Mode: Take Turns (the week's number, as before), Always Mystery Badger / Badger Treasure Trail / Support Squad Relay, or No Featured Mode (the `modes` switch). Invitation: Open It Once a Week or Don't Open It (the `popup` switch). Review names each change. BACKEND, both halves: Compass's settings gain `mix` (`cpSettingsOf`, `cpMixFor`; a stored mix that does not add up is read as the default for its size, and `adminCompassSave` refuses one sent that does not — "Unable to Save. The mix must add up to the round's {n} questions."); `pickRound` serves the stored mix instead of the fixed 1 · 2 · 2; the reward settings gain `quiz.featured` (`quizOf`), which `weekOf()` honours for the board, a weekly-mode answer and the Treasure Trail; and `saveRewardSettings` now keeps every other part of its row — it rebuilt the row from three named parts and would have dropped the featured mode on the next Save Amounts. Reading recorded: "question mix" for Who's That Badger? stays each member's own (question types are a member preference) — the admin side of a mix is Compass's, which §13 names; Compass's weekly modes join this wizard when BC-07 builds them. Evidence (`_xfer/overnight-20261004/am65/`): walk 40/40 at 1280 and 390 with keyboard (his mix reads Varied Practice and is written out 1 · 2 · 2; Quick Rounds three; Known at 6 of 8 caps the reviews at 2 and never exceeds 8; Custom when no choice matches; a typed size takes its default mix; 12 refused; featured mode and invitation saved; reopened as stored; a repeated run changes nothing; a refusal saves nothing; arrows move the slider); suite_compass 138/0 (the default mix, a mix that does not add up refused, a round of three all new stored and served; the twins agree on four new setting shapes); suite_peoplequiz 267/0 (Take Turns by default, Always Treasure Trail makes this week's mode the trail, a later Save Amounts keeps it, an unknown mode reads Take Turns) |
| AM6-6 | Recognition wizard: badges — creation, artwork, costs, manual and bulk awards — extends AD2-5's wizard | AD2-5 | **Complete 5 Oct 2026** — Add a Badge keeps its four steps (Details · Appearance, the artwork · Earning, the coin price · Review) and now also EDITS: each badge row in Badges & Styles has an Edit button (named "Edit {badge}") that opens the same wizard with every answer filled and the badge's id on the row, so `adminSaveBadges` updates it; the Review's server check lets a badge keep its own name, says "Ready to save.", and the toast says "Badge saved". Awarding stays its own flow: Award a Badge step by step (`rwzAwardBadge`, the ✨ at the end of the badges bar) — Badge (only those set to be awarded and available, with their art) · Who (the full forms' picker: search, Add a directorate including Everyone, Clear, a count) · Reason · Review, which asks the server first: `adminAwardBadge` gains `preview: true` (both halves), checking everything the award checks and writing nothing, and the review names everybody who receives it and everybody who already holds it and is skipped; a review where everyone already holds it refuses with "Choose someone else." The award itself never issues a badge twice (the server's unique holding). The Add a Badge wizard now leaves the page when closed (observation 406). Evidence (`_xfer/overnight-20261004/am667/`): walk 60/60 with AM6-7 at 1280 and 390 with keyboard — the awardable badge offered, Everyone ticks the roster, the review's counts equal the roster less the one holder and name the holder, the preview writes nothing, the award reaches each once, run again it awards nothing and says why, Edit opens filled, saves onto the same badge, opened twice holds one copy of its fields; suite_peoplequiz 260/0 with the preview case (Ben would receive it, Ada already holds it, an unknown address named, nothing written) and the bulk award run twice awarding nothing the second time |
| AM6-7 | Recognition wizard: manual points and coin awards | AM6-3 | **Complete 5 Oct 2026** — Award Points and Coins (`rwzAwardPoints`), the ✨ at the end of the Award Points card's bar. Who (the same picker) · How Much — A Thank-You (10 points), A Notable Effort (25 points and 10 coins), A Big Contribution (50 points and 25 coins), Exact Amounts, with both boxes always shown and the choice following the numbers · Reason · Review naming each person, what each receives, the reason and the total ("2 members · 60 points · 10 coins"), and "Each person is paid once, however often this is submitted." `adminAwardPoints` gains `coins` (both halves): points and coins each 0 to 1000 and at least one above 0 — "Unable to Award. Enter points or coins, up to 1000 of each." (new key `srv:recog:amount`; the points-only call is the award it always was). One key for the whole wizard, made when it opens, so a refused save reopened and submitted again pays once. Change History reads "{n} members awarded {points} points and {coins} coins — {reason}" (`srv:recog:log-points-coins`) when coins are given, and the old sentence otherwise. Evidence: in the AM6-6 walk (`am667/am667-walk.txt`) — nobody chosen refused, the search narrows, Exact stays pressed, nothing-to-award refused with the server's rule, blank reason refused, Back keeps people and amounts, a refusal pays nobody, applied one row each at 30 points and 5 coins under one key, Change History in plain words; suite_peoplequiz: the new amount rule, more than 1000 coins refused, points and coins submitted twice paying once, the Change History sentence, coins alone an award |
| AM6-8 | Recognition wizard: scheduled challenges — eligibility, prizes and winner selection | AM6-3 | **Complete 5 Oct 2026** — Set Up a Challenge (`rwzChallenge`, the ✨ at the end of the challenges bar) over `adminSaveChallenge`, carrying every field New Challenge has: Which (a new challenge, or one already set up — so it edits as well as creates, while the Edit button stays the full form) · What (title, description, how to take part, image; taking part: Join with an optional note, or a short entry or a link) · When (One Week, Two Weeks, A Month from now, each ending at 11:59 pm, or Exact Dates; Chicago wall-clock times, the shape the server reads, with a sentence saying the span) · Who (All members, Selected directorates, Selected people with the picker) · Prizes (Recognition Only, A Small Prize 25 points and 10 coins, A Big Prize 100 points and 50 coins, or exact; the prize badge) · Winners (A super admin chooses, or each automatic rule with its N; how winners are chosen, which members read) · Review, with Publish or Save Draft for a new or draft challenge. Choose Winners step by step (`rwzResolve`, the ✨ at the foot of Waiting for Results) over `adminResolveChallenge`: which challenge, who won — several for a tie — or Close With No Winner, a short explanation, and a review of what is paid, which says it is final. Closing either wizard decides nothing: the challenge stays in Waiting for Results. Evidence (`_xfer/overnight-20261004/am68/`): walk 52/52 at 1280 and 390 with keyboard — untitled refused, the week's end at 11:59 pm a week on, typing a date makes it Exact Dates, an end before the start refused in the server's words, an empty directorate choice refused, the review names prizes and the rule ("The first 3 entries"), saved as a draft with every answer, edited through Which onto the same challenge and published, no winner refused, dismissed still waiting, a tie paid both winners once, nothing else in the ledger; suite_peoplequiz 263/0 with three new cases (a refused decision leaves it waiting; a tie pays each winner once and a second decision pays nobody; no winner pays nobody) |
| AM6-9 | Recognition wizard: leaderboard presentation and display settings | AM6-2 | **Complete 5 Oct 2026** — Set Up the Leaderboards (`rwzBoards`), the ✨ in Badges & Styles' Title Name card. Standings: Standings and Weekly Leaders, Standings Only, No Standings ("The games still play"), Custom when Weekly Leaders is on with the leaderboards off; while Badger Compass is on, its own board Show It / Hide It. Title: the leaderboard title's name with a live preview of the chip (blank is the shipped name). Review: what starts and stops working, the new title, a dependency warning, a note when Recognition is paused. Saves `adminSetRewardFeatures` with only the board switches that changed, then `adminSetQuizShop` with the title only — never the shop's prices; a refusal of the title says the standings were saved. Evidence: in the AM6-3 walk (`am63/am63-walk.txt`), 1280 and 390: stored state shown chosen, title previewed as typed, review names Weekly Leaders stopping and the new title, applied with no other switch moved and the amounts and economy untouched, reopened shows Standings Only, no ledger row |
| AM6-10 | The recovered Compass sources reconciled against BC-07 and BC-12.7 to BC-12.15 | — | **Complete 5 Oct 2026** — both files' sha256 equal `compass-sources/README.md`'s; both read to their last line; each sub-item's reconciliation is in BC-07's and BC-12's sections |
| AM6-11 | The copy-review export refreshed once this continuation's wording is final — extends AM4-3 | AM6-1–9 | **Complete 6 Oct 2026:** `copy-review/Intranet-Copy-Review-2026-10-06.xlsx` and `.csv`, 17,280 rows, 34 tabs, `--live a6637e2`; untouched read-back of both 0 changes, 0 refused; two keys with two wordings found by its collision report and fixed (76eb252) |

# HIS ANSWERS OF 5 OCTOBER 2026 (07:30) — BADGER COMPASS APPROVAL

**Source:** `_xfer/overnight-20261004/answers-20261005.md` §2, his decision on observation 403 (an approval was given to
a question's evidence, not its wording). Also recorded from the same file, as facts: §5 iCloud Desktop & Documents stays
on, and checks run from a copy outside the synced folder; §6 the ten database suites (`ops/coverage.mjs`, `ops/p1_*` to
`ops/p6_*`) run only through `node ops/check.mjs` — his settings change, committed as 9bb02c9.

| ID | Item | Depends on | Status |
|---|---|---|---|
| BC-14 | A wording change to an approved question returns it to draft | BC-08 | **Extended by AM8-3 (every revised question back to draft) — amendment 8, 5 Oct 2026; open.** **Complete 5 Oct 2026** — every bank question carries `wh`, the hash of its wording (`cpWordingOf` in `netlify/lib/compass.mjs`: everything a member reads or is marked against — prompt, help, options and their parts, cards, accepted answers, explanation, the format's shape — and none of the bookkeeping: id, status, version, stamps, evidence links, scenario), recorded for all 430 by `ops/compass_stamp.mjs` with every version left at 1. An approval now stores the version it was given to (`v`, both halves), and `cpReviewOf` and its Mock twin count it only for that version; an approval from before versions stands for version 1. `node ops/compass_stamp.mjs` raises `v` and records the new `wh` for any question whose wording changed; `--check` names any that changed without a new version. The copy-review import now writes question-bank rows (the same staleness, placeholder and line-break refusals as every row; a cut, and a card that is a resource's catalog name, refused), then runs the stamp and re-derives `netlify/lib/builtin-compass.mjs`, so each reworded question lands as a new version, draft; its round trip reads the bank back, and the export's note on bank rows now says what happens. Evidence (`_xfer/overnight-20261004/bc1415/`): `bc14-acceptance.txt`, in a fresh copy of the package — a server keeping its database approves np-writing-center at version 1; the review pack rewords its prompt and accepted answer; the import applies both rows (integrity OK, 7 of 7), np-writing-center becomes v2; the stamp check is clean; the server restarted on the rebuilt bank reads it draft; approved again, approved. suite_compass 146/0 (every question's wording hash current; the wording hash moves with the prompt, the explanation and an option and not with status, version or stamps; approve v1 → reworded v2 reads draft → approved for v2; four version/approval cases agree in both halves) |
| BC-15 | Bulk approval of questions and location records in Recognition › Badger Compass | BC-08 | **Extended by AM8-3 (revised questions re-approved, in bulk where it helps) — amendment 8, 5 Oct 2026; open.** **Complete 5 Oct 2026** — a checkbox on each question waiting for review and each unverified location record, named "Select: …"; Select All Shown (only what the current filter shows, focus then on Approve Selected), Clear Selection, and Approve Selected (n); the selection is kept across filter changes. One call to `adminCompassReviewBulk` (tier `super`, both halves) puts each item through the single approval's own checks — a location record a map question rests on, evidence that changed or a hidden resource — and refuses an item by name with its reason while the rest still apply; location records go first, so a map question approved in the same press may rest on one approved with it; approvals record the version (BC-14). Each approval is written as its own Change History row, identical to a single approval's: the handler returns `_logs` and the router (and the Mock's `done()`) write one row per entry as action `adminCompassReview`; the bulk call writes no row of its own. The result under the bar says how many were approved and names each refusal. Evidence (`_xfer/overnight-20261004/bc1415/`): suite_compass 146/0 — a member cannot call it; three questions and one whose sources changed: three approved, the fourth refused by name with "…has changed or is hidden. Rewrite it first.", four results; those three read approved; Change History holds exactly three rows, each `adminCompassReview`; nothing chosen refused in words. Walk 20/20 at 1280 and 390 with keyboard (`bc15-walk.txt`): a checkbox on every waiting question, Select All Shown takes the filtered kind only, the selection survives a filter change, the approval reaches exactly those with one Change History row each, they leave the waiting list, location records approved together, Space selects |

# ORG CHART AND ORGANIZATIONAL DESIGN — ADDENDUM 5b OF 5 OCTOBER 2026

**Source:** `_xfer/overnight-20261004/addendum-5b-20261005.md`, approved by Nicholas; it replaces addendum 5 of 4 Oct
(21:22), which was not queued on 4 Oct. Reference picture: `_xfer/overnight-20261004/addendum5/organizational-design-rev-20260312.png`
(his slide "Organizational Design at Badger Supports", revised 12 Mar 2026). **His three goals, which outrank the rest:**
(1) not overwhelming or cluttered — both views open calm and sparse, detail on request; (2) photo and title first — a card
leads with the photo and the position title, then the name, and nothing else; (3) Organizational Design closely mirrors
the picture, as live, editable data. **Recorded facts:** Nicholas approved the SPILL policy and SPILL governance on 4 Oct
2026 (project memory `areas/badger-spill.md`); the SPILL policy Google Doc's "proposed / approval pending" label predates
that approval. Other organizational claims follow the project's authority order — the ratified Constitution and Bylaws
(25 Mar 2026, unless a later ratified version exists); where a verified source conflicts with one of his defaults, the
conflict is recorded on the item and the build continues. **Linked:** Q40 (an org-design chart, structure only, no
names, 11 Aug 2026) is ORG-4's structure view; ORG-3's people chart is the later request.

| ID | Item | Depends on | Status |
|---|---|---|---|
| ORG-1 | Two buttons on People › Who to contact, one large dialog, one switch between the views | — | **Placement replaced by AM7-17 (amendment 7, 5 Oct 2026):** was "a bar just above the Who to Contact fold"; now the People page header action group. **Complete 5 Oct 2026** — Org Chart and Organizational Design in a bar just above the Who to Contact fold (`orgDoorsHTML`), usable while it is closed; one large dialog (`orgOpen`; the whole screen under 600px) with one switch that keeps the chosen directorate; every opening starts calm (no selection, no filter, every branch collapsed). The keyed message's "Who to contact" link closes the dialog, opens the fold and puts focus on it. Focus in on open and back to the door on close, a visible Close, Escape closes; the editing launcher docks as in every dialog. Evidence in `_xfer/overnight-20261004/org/`: `org-walk.txt` (56/56 at 1280 and 390, keyboard) |
| ORG-2 | Org Chart data: people, positions, relationships, his reporting defaults, overrides, vacancies | ORG-1 | **Replaced in part by AM7-13 (amendment 7, 5 Oct 2026):** was a single lead per Peer Facilitator (the Lead Peer Facilitator rule); now many-to-many coordination links, a relationship distinct from supervision. **Complete 5 Oct 2026** — `netlify/lib/org.mjs` (pure: `orgConfigOf`, `orgKindsOf`, `orgResolve`, `orgValidate`) and `netlify/actions/org.mjs` (`orgChart` user, `adminOrgSave` super); the Mock's twins are generated from the library and held equal by `ops/suite_org.mjs` (registered in `ops/check.mjs`). People are read from the roster on every open — never stored; positions are `pos:` + the title's slug, so turnover needs nothing edited; his eight rules in his order, the first three specific; a person two specific rules claim for different positions, a directorate with more than one Director (until a maintainer chooses its Director), a title no rule covers, a target held by two people — each FLAGGED, never guessed; directors never routed through the Managing Director. Persistent positions show Vacant and keep their lines and branch, their reports never moved; a roster that cannot be read is "personnel data unavailable", nobody vacant, configuration untouched. Overrides are tied to the position, or to one holder and lapse (flagged) when the holder changes; dual lines are typed (shared or secondary) and never a second appointment. Validation refuses self-reporting, a missing position, a broken head and a cycle by name; a stale save (`base` ≠ stored version) is refused. Shipped structure in `repo/modules/org-design.json`, read by the server through the generated `netlify/lib/builtin-org.mjs` (`derive-builtin-org.mjs`; the function cannot read repo/modules at runtime — the Compass pattern) and by the Mock from the page's inline data; stored changes in kv `org_config` (a restore-point store, both halves). Members get no flags, version or maintainers' marks. Change History label "The org chart's structure". **Recorded reading:** a person's directorate is the profile's `area`, as the quiz and training rules already read it. Evidence in `_xfer/overnight-20261004/org/`: `suite-org.log` 52/52 (every row of his table, both SPILL exceptions and the Lead Peer Facilitator rule, the three never-guess flags, vacancy, turnover, roster failure, overrides, dual, lapsed override, validation, the generated copy, the twins over six configurations × four rosters and a deliberately broken twin caught; on the real function the chart from an uploaded roster, member view, refusals by name, stale save, Change History) |
| ORG-3 | Org Chart view: photo and title first, uncluttered, searchable, list view | ORG-2 | **Opening view replaced by AM7-7 and director row by AM7-8 (amendment 7, 5 Oct 2026):** was "opening centred on the Executive Director with every branch collapsed"; now centred on the signed-in member with View Full Screen (an unplaced member gets the overview); was directors in one row under the Executive Director; now associate directors reporting to the Executive Director attach to the left side of that node. **Complete 5 Oct 2026** — the tree drawn by nested lists with their own connector lines, opening centred on the Executive Director with every branch collapsed and a count; the card is photo (initials when none or when it fails), then the position title, then the name — asserted on its DOM order — and a compact option without photos; directorate colour as the card's top edge (the site's ownership hues). Selecting a card opens a panel: Reports to / You report to, Reports to {name} / Reports to you, directorate, dual lines, contact — never "direct report". Dual lines hidden until a card is selected or Show All Relationships is on, then drawn dashed with a legend. Search by person, position or directorate opens collapsed branches; a directorate filter; Find Me centres the member or says why they are not placed; Expand All, Collapse All, zoom, Fit View, Reset View in a View menu; a List view by directorate, the default on phones; advisors, University Health Services partners and anybody not yet placed in compact folds beside the chart. Evidence in `_xfer/overnight-20261004/org/`: `org-walk.txt`, `chart-*.png`, `list-*.png` |
| ORG-4 | Organizational Design view, mirroring his slide — absorbs Q40 | ORG-2 | **Director row replaced by AM7-8 (amendment 7, 5 Oct 2026):** was every director in one row under the Executive Director; now associate directors reporting to the Executive Director attach to its left side, the rest keep their places. **Complete 5 Oct 2026** — his slide from data: the advisors stacked and bracketed left of the Executive Director (the largest box), the Managing Director and Campus Relations to its right; the four columns in his order with every unit and function; the Technical footnote as a dashed dual line shown on selection or with Show All Relationships; "rev: 3/12/2026" until a maintainer changes the design. Colours are the site's (Business Development purple, not the slide's blue — the site's colour wins, by the addendum). "Crisis Intervention" shown as "Crisis Response Referral" (non-clinical; the approved wording is not in the records — his to choose, in the report). Selecting a box opens a panel: what it owns, its accountable position (linking to that branch in the Org Chart), its dual report, and the maintainers' purpose, responsibilities, collaborations and pages where written. Every box is "from the 12 Mar 2026 design, not yet confirmed" until a maintainer confirms it — a small named dot only maintainers see, members never. Evidence in `_xfer/overnight-20261004/org/`: `design-side-by-side-1280.png` (the view beside the PNG, checked box by box: top row, four columns, 3+3+2+3 units, every function, footnote, revision date), `design-member-1280.png`, `org-walk.txt` |
| ORG-5 | Maintenance for future student leaders | ORG-2–4 | **Complete 5 Oct 2026 (structure)** — Admin › People › Org Chart (`adminOrgPane`, super admins, `#/admin/orgchart` in gates/routes.json): Needs a Decision, one row per decision (a directorate's Director is one choice however many wait on it); Each Directorate's Director; Reporting Exceptions with Edit and Reset (one position back to the defaults, nothing else), a dialog whose sentence says what will be saved before it is; Positions Kept When Empty (add, stop keeping); Advisors and Partners with no account; The Design's Boxes (confirm, which sets the revision date to that day). Every save goes through `adminOrgSave` with its version, into Change History; a whole earlier version is a site restore point, which carries `org_config`. **Not built, recorded:** editing the slide's own box text, colours, grouping, card fields and initial expansion — colours are the site's ownership hues by the addendum, the card's fields are his goal 2 and the opening is his goal 1, so none is a setting; box text changes in `repo/modules/org-design.json`. Evidence in `_xfer/overnight-20261004/org/`: `orga-walk.txt` 26/26 at 1280 and 390 (choosing a Director clears its decision, an exception previewed then saved then — after a refused stale save and a reload — reset alone, a kept position Vacant, a partner with no account, a confirmed box loses its mark and dates the design, every save in Change History) |
| ORG-6 | Updates without a manual rebuild | ORG-2–5 | **Complete 5 Oct 2026** — **the stated expectation: a change is on screen at the next opening of either view or the next switch between them**; every opening and every switch reads `orgChart` again (the roster as it is then). While it loads, the last answer stays, marked busy; failed and unavailable states say so. Evidence in `_xfer/overnight-20261004/org/`: `org-walk.txt` — a departure (the position stays, Vacant), a role change and a photo change each on the next open; a roster failure stated, nobody vacant; a structure change (a partner) in `orga-walk.txt` |
| ORG-7 | Test data and verification | ORG-1–6 | **Complete 5 Oct 2026** — the demo's structure (`org_config` in the Mock's seed, fictional): a vacancy (Director of Equity & Belonging), the Technical-and-Engagement dual line, a University Health Services partner with no account, Programs' and Engagement's Directors chosen and Wellness & Support's left so its flag shows; the roster supplies missing photos, both SPILL exceptions and the Lead Peer Facilitator rule; `s.orgRosterDown` simulates a roster failure; turnover is walked. The evidence table of addendum 5b, row by row: two buttons while collapsed — `org-walk.txt`; linked views — direct entry and switching; his defaults — `suite-org.log`, server and Mock; photo and title first, vacancies, fallbacks — card order asserted, `chart-vacancy-*.png`; advisors, UHS, dual — distinct folds and a dashed line, `chart-dual-*.png`; uncluttered, navigable — Find Me, search into collapsed branches, list, keyboard, phone; mirrors the slide — `design-side-by-side-1280.png`; customization persists — edit, reload, Reset (`orga-walk.txt`; a second session is the server's: `suite-org.log` reads every save back from a fresh request); updates — `org-walk.txt`; nothing else broke — `node ops/check.mjs --browser`. **Untested:** an independent reviewer's inspection (none was available) |
| ORG-8 | Handoff: a maintainer guide in `docs/` | ORG-1–7 | **Complete 5 Oct 2026** — `docs/ORG-CHART.md` (where everything comes from, turnover, vacancies, his rules, external contacts, exceptions, recovery, the design), its `AUTHORITATIVE` entry in `tools/docs_budget.py` and its README row in one commit; `docs/BUILD-AND-DEPLOY.md` lists `builtin-org.mjs` (and `builtin-compass.mjs`, which it had missed) with what catches each stale. `docs_budget --strict`: 0 P1. His decisions are in the run's report |

# AMENDMENT 7 OF 5 OCTOBER 2026 (12:40 CHICAGO) — 26 REQUESTS

**Source:** `_xfer/overnight-20261004/addendum-7-20261005.md`, approved by Nicholas on 5 Oct 2026; continues the run
(`brief.md` and amendments 1–6), does not restart it. **Settled and not reopened:** Edit fixed bottom-right of the
viewport (AD2-7, AM6-1); the leaderboard's Combined / All time default (AM6-2); one points account and one coin wallet;
the morning answers; the SPILL policy and governance; permissions, privacy, CLAUDE.md's eight rules, archive-never-delete,
every completed item. **Chart configuration is not a claim about appointments:** every reporting line, grouping or
"principal director" setting below is how the chart is drawn, labelled so in data and admin; it never creates, changes
or asserts an appointment, title, permission or Board decision. **Real people** stay in live data, never `repo/`; live
records may be read for AM7-9, AM7-11, AM7-12 and AM7-13 only, and are referred to here by item and role. **Order he
suggested:** AM7-1 and AM7-6; AM7-2; AM7-19; AM7-3, AM7-4, AM7-20; AM7-5; the org chart group (AM7-9, -11, -12, -13
data, then -24, -8, -7, -25, -14, -26, -15, -17, -10, -23); AM7-18 and AM7-16; AM7-21, then AM7-22 last; then AM6-11.

**Replacements recorded** (each also in the row it changes): ORG-1's placement → AM7-17; ORG-3's opening view → AM7-7;
ORG-3 and ORG-4's single director row → AM7-8; the single-lead assumption for Peer Facilitators (ORG-2) → AM7-13.

| ID | Item | Depends on | Status |
|---|---|---|---|
| AM7-1 | Footer whitespace — extends AD2-7 / AM6-1 | AD2-7, AM6-1 | **Complete 5 Oct 2026 (BATCH-24).** Measured before: the footer carried a launcher-high band under its last line at every width — 135px tall at 1280 and 768 (91px under its text), 216px at 390 — although at 1280 the centred footer ends 188px short of the launcher's column. **Choice:** the 24 Aug 2026 ruling that the footer sits at the bottom of a short page ("THE FOOTER STOPS FLOATING", his words) stands — the space above it on a short page is the page's own; what is removed is the band. `footFabCheck()` in app.js, with the launcher on the page: no band where no footer line comes near the launcher (`foot-fab-clear`); otherwise side padding when that wraps the lines clear of its column for less height (`foot-fab-side`); otherwise the band, which stays the stylesheet's default so a first paint is never covered. After: 62px at 1280 (18px under the text: its own padding), 85px at 768, 176px at 390; edit mode unchanged — the page leaves the edit bar's height and 16px (96, 144, 138px). The launcher is at the same viewport position at the top, middle and bottom of a long page; scrolled to the end, no footer link is under it (`elementFromPoint`). Evidence in `_xfer/overnight-20261004/b24/`: `b24-walk.txt` (short and long pages at 1280, 768, 390, in and out of edit mode), `foot_measure.mjs` and `foot_lines.mjs`, screenshots |
| AM7-2 | Hidden test accounts | — | **Complete 5 Oct 2026 — published in BATCH-25 (628b38a, deploy 6ac3f588835cbf0008396de6); live bundle and /api carry `adminSetTest`.** **Built 5 Oct 2026 (BATCH-25).** A super admin marks or unmarks a test account — never inferred — with `adminSetTest` (tier super, both halves, in Change History as "A test account marked or unmarked"): on the person page (Mark as Test Account / Unmark Test Account, with a sentence saying what it will do first); the flag is `test: true` on the profile, so it travels through a backup and a restore. **Left out in the server's own reads** (`isTestProfile` in netlify/lib/store.mjs; SQL joins say `COALESCE(p.profile->>'test','') <> 'true'`): the directory and so member search, the org chart, Who's That Badger?'s faces, send list, Squad Boost and its boards, the overall and quiz boards, the Compass board, the leaderboard pop-up, another member's view of its badges, automatic challenge winners, and a winner chosen by hand (refused in words). **Kept, labelled Test:** the roster, the person page, a director's or super admin's directory. It signs in and is held to a member's permissions; it sees itself. **Choice:** it is left off the org chart for everyone, since a test account holding a real title would otherwise claim that position and raise a false flag; an admin tests the chart by signing in as it. Evidence in `_xfer/overnight-20261004/b25/`: `suite-ta.log` 28/28 on the real function (marking refused to a member and a director; every read above with the test account having earned Compass and quiz points first, so its absence is a real absence; present and labelled in the roster and a director's directory; held to member permissions; automatic and hand-chosen winners; unmarking restores each read), `b25-walk.txt` 28/28 in the demo at 1280 and 390 (the person page's button and its sentence, the roster's label, a member's People page, directory, quiz faces, send list, boards and org chart without the account that tops the Compass board, and back after unmarking) |
| AM7-3 | Back to Resources on Compass Play — extends AM4-6 | AM4-6 | **Built 5 Oct 2026 (BATCH-26).** `#play-back`, "Back to Resources", top left of Compass Play as a page (`renderPlayPage`), a link to #/resources that keeps the round once more as it goes (the round and an answer not yet checked are already kept on every choice, `cpKeepRound`). Walk (`_xfer/overnight-20261004/b26/`, 1280 and 390): leave on question 2 with an answer chosen and not checked → Resources, round kept at the same question with the same pick; come back → Continue → the same question, the same answer chosen; reload → the same again; finish → each of the round's answers stored once, each paid answer's award once, no duplicate reward key; a Point Boost in use lost one use per paid answer, not one per visit |
| AM7-4 | Centre and simplify Compass Play — extends AM4-4 / AM4-5 | AM4-4, AM4-5 | **Built 5 Oct 2026 (BATCH-26).** The start screen is one centred column (`.cp-stack`, up to 440px): Play — Quick Practice, or the member's chosen mode — as the one main action; then Choose a Mode, Review N Due when something is due, This Week when a mode is featured and is not already theirs, Explore Resources. Adventure and every other way in moved into Choose a Mode (AM8-1); nothing removed. **AM4-4's inventory re-walked: 75 of 75 reachable** (`b26-inventory.txt`; two paths moved and named: Adventure is under Choose a Mode, and the leaderboard page's Play has been its Play card since AM6-2). **AM4-5's scroll measurements, published tree against this one** (`b26-scroll-before.txt`, `b26-scroll-after.txt`, 1280 × 800, 1440 × 900, 390 and 200 % zoom): no Compass number worse; the start screen scrolls 188 → 120px at 390 and 341 → 339 at 200 %, and at desktop is taller (643 → 707px) with nothing to scroll. Found by the measurement and fixed before commit: every round under five was flagged short, so Adventure's first question (its map) grew a line and needed 23–46px more scrolling; now only a chosen kind that ran out is short (observation 415). Two Who's That Badger? rows differ between runs because each run draws different questions; this batch's CSS is scoped to `.cp-dlg` and `.play-page` |
| AM7-5 | A fresh set of resources first on each visit (Resource Finder) | — | **Built 5 Oct 2026 (BATCH-31).** The Resource Finder's order (`findResults`) is unchanged at every level that means something — Badger Supports' own first (his 1 August ruling), search relevance, deprioritised last, on campus first, then the catalog's rank — and what is still TIED after all of that now comes in an order drawn once per visit (`findVisitKey`, a hash of a per-visit number and the resource id) instead of by name. A visit begins on arriving at #/resources from anywhere else, or on a reload; leaving the page ends it (`route()` clears `FIND.seed`). A re-render, a topic chosen and dropped, a filter, Show more, list or map all keep the visit's order. With a search, ties keep their name order, so a search orders the same way on every visit. The number lives in memory only: nothing about a visit is stored (rule 5). **Choice:** the shuffle sits below the catalog's rank rather than above it — 192 of 304 resources carry a rank and 91 share the most common one, so the top of the list changes visit to visit while the four highest-ranked (urgent) resources still lead, reordered among themselves. Walk (`_xfer/overnight-20261004/b31/b31-walk.txt`, 20/20 at 1280 and 390): three visits, three different selections first; within a visit a topic chosen and dropped, Show more, and a search typed and cleared all keep the order; a search for "food" orders the same on two visits; a reload is a new visit; Badger Supports' own fold still first; the top-ranked set still right under it; no stored key for an order, seed or visit. **Found by the check's render gate and fixed:** Finder cards had no `data-nostamp`, so the edit layer minted positional copy keys for each card's name and summary ("li3>h3") — with a per-visit order the same key held a different resource each visit (R5, 17 P0), and an in-place edit would have landed on whichever resource sat there; it was already fragile under a filter. Cards now carry `data-nostamp` (catalog data, edited with the resource's pencil); their own words keep their explicit keys. The live site holds no override on any of those positional keys (counted, 0 of 36). |
| AM7-6 | Event pop-up wording when there is no sign-up — extends the events rows | — | **Complete 5 Oct 2026 (BATCH-24).** A fourth sign-up state, `info` — marked Sign-Ups Full with no sign-up link — in `signupState()` (repo/assets/js/pages/events.js), labelled exactly **Information Only - No Sign Ups Available** under its own key `ev:signup-label:info-only`: on the card's pill, in the event sheet as a note with nothing to press, and in Home's Coming Up pop-up (which now reads the events page's own rule, `BSI.eventSignup`, instead of a second copy). It used to read as No Sign-Up Required / "Just turn up". **Choice:** "Open to All" is in no source file, so it came from the event's own audience line or a live edit of the No Sign-Up Required label; the info state has its own key, and an everyone-is-welcome audience line (`openInvite`) is not shown beside it — a narrower audience still is. Events with a sign-up link keep their Sign Up button; no-sign-up events not marked full still say Just Turn Up. Evidence in `_xfer/overnight-20261004/b24/`: `b24-walk.txt` (each state against the sheet, the card and Home's pop-up at 1280 and 390), screenshots |
| AM7-7 | The org chart opens around the member — replaces ORG-3's opening view | ORG-3 | **Built 5 Oct 2026 (BATCH-33) — replaces ORG-3's calm opening.** The chart opens on the signed-in member's own card: the branches above it open, the card chosen, its details naming who they report to ("You report to"), who **works alongside** (the others with the same supervisor) and who reports to them; their own branch open. **View Full Screen** sits beside Find Me (Exit Full Screen returns); Fit, zoom and Reset stay in View. A member with no placement sees the overview and "You have no placement on the chart yet. Your roster title and directorate decide it." — never a guessed place. **Choice:** a person is one card on this chart, so "several assignments" are their extra lines (shared or secondary), named under "Also reports to" on that one card. Walk (`_xfer/overnight-20261004/b33/`, 24/24 at 1280 and 390, by keyboard): a placed member, an unplaced person, a person with two lines |
| AM7-8 | The Executive Director's associate directors on the left — replaces part of ORG-3 and ORG-4 | ORG-3, ORG-4 | **Built 5 Oct 2026 (BATCH-33) — replaces part of ORG-3 and ORG-4.** The associate directors who report to the Executive Director attach to the left side of that card (`.org-side-l`, joined to its side), the directors keep their row below; presentation only, no line changes. The list states it in words ("Reports to Executive Director"). Walk (`_xfer/overnight-20261004/b33/`, 24/24 at 1280 and 390, by keyboard): both demo associate directors on the left |
| AM7-9 | A SPILL member missing from SPILL (ORG-2 data) | ORG-2 | **Built 5 Oct 2026 (BATCH-32) — the cause was the chart's rule, not the record.** The member's live roster row (read for this item only, matched on one exact name to one active row) has the title General Volunteer, no directorate, and a SPILL role. The chart decided SPILL from the directorate or the title alone, so a general volunteer holding a SPILL role was drawn under the Managing Director; the site's own answer to "is this person in Badger SPILL" (`inSpill`, netlify/lib/store.mjs) is the role or the directorate. **Fix:** `orgKindsOf` now places somebody whose only place would be "general" in SPILL when the roster holds a SPILL role for them (both halves; the role is read on the server, never sent). Somebody with a directorate keeps their place: two Wellness & Support directors hold a SPILL role beside their post, and a rule that moved every role-holder would have put them under the SPILL lead. **Note for Nicholas:** nobody holds Associate Director of SPILL today, so SPILL members are drawn under that position as kept-when-empty (Vacant), as his rule 2 says. Suite (`suite_org` 72/0): the volunteer with a role moves, one without stays under the Managing Director, a director with a role keeps their line, both halves. |
| AM7-10 | Org chart customization in Admin — extends ORG-5 | ORG-5 | **In part, 5 Oct 2026 (BATCH-32):** Reset is now **Return to automatic** that sticks — it stores an exception with no target, so an exception shipped with the chart's configuration (AM7-11, AM7-12) is turned off rather than coming back from underneath (walked: reset, reload, still gone); an import or a recalculation never erases an exception (AM7-24). **BATCH-33:** each exception now says what it replaces ("Instead of … , the automatic line", worked out on the server by resolving without it, both halves), and the pane names the three kinds of change — where a box is drawn (presentation), who someone reports to (a relationship, set here), a roster role (Admin › People, never here). **BATCH-34:** the setup wizard (AM7-23) and the team choice on the full form — **Complete 5 Oct 2026.** |
| AM7-11 | Workshops coordinators (ORG-2 data) | ORG-2 | **Built 5 Oct 2026 (BATCH-32).** Both members' live rows were found (one exact match each); both hold the same position, Program Coordinator in Programs, and exactly two people hold it; a Director of Workshops is on the roster. Programs has two Directors and its live head setting names the Director of Craft Nights, so both were drawn under that Director. **Fix, as chart configuration:** an exception for the POSITION — Program Coordinator reports to Director of Workshops — shipped in `repo/modules/org-design.json`'s `overrides` (titles only, nobody named; the live stored configuration holds no exceptions, so the shipped one applies). No record was created or changed, and no duplicate. **Choice:** the roster title stays "Program Coordinator"; the chart shows roster titles, and changing a title is a roster change (AM7-10 keeps that out of the chart) — see the end-of-run report. Found while building and fixed: an exception whose target has nobody on a roster refused every other save in the pane; a save is now refused only for a problem it brings (both halves), and an exception for a position nobody holds is dormant. |
| AM7-12 | A Programs Coordinator placed under her lead (ORG-2 data) | ORG-2 | **Built 5 Oct 2026 (BATCH-32).** Both identities resolved from the roster: one active row each for the two given names (no second candidate, so no blocker). The coordinator holds Programs Coordinator, held by one person; the lead is the Director of Craft Nights. The live head setting for Programs already drew her there; to keep it true if that setting changes, an exception for the position — Programs Coordinator reports to Director of Craft Nights — is shipped beside AM7-11's (chart configuration, nobody named). |
| AM7-13 | Wellness & Support's structure — extends ORG-2 and ORG-4 | ORG-2, ORG-4 | **Built 5 Oct 2026 (BATCH-32).** **The principal director:** the live configuration already names the Director of Advancement as Wellness & Support's Director; the chart now draws W&S's directors as a TEAM around that position (`teams.wellness.principal`, shipped; `team` links of type collaboration, a solid green line and "Works with, as a team" in the details and the legend) — never as reporting lines. **The other three:** current records hold two other W&S directors (Education, Development), not three — **blocker, in the end-of-run report**. **Coordination**, Lead Peer Facilitator ↔ Peer Facilitator, many-to-many and never supervision (`coord`, a dotted green line, "Coordinates with"): suggested ONLY from documented group assignments — the same group time on the roster (`psgSlot`; "Unassigned", "Pending" and the like count as none) — plus links a maintainer sets by hand, less documented ones a maintainer takes away; the pairs are roster addresses, stored only in the live configuration, never in the shipped file. Admin › Org Chart › Coordination lists every link and where it came from, Remove, Add a Link, and how many leads and facilitators have none (the review list). **Live today:** none of the 10 facilitators shares a recorded group time with any of the 3 leads, so nothing is suggested and all wait on the review list — no weak clue was used. Suite (`suite_org` 72/0) and demo walk (`_xfer/overnight-20261004/b32/`, 20/20 at 1280 and 390): the team, a documented link, nothing from no shared time or from "Unassigned", a link taken away staying away, one set by hand beside documented ones, coordination leaving reporting lines alone. |
| AM7-14 | Chart title and visual treatment (ORG-3) | ORG-3 | **Built 5 Oct 2026 (BATCH-33).** The dialog is titled **Badger Supports Org Chart** (its own key; the People button keeps "Org Chart"); cards keep their directorate's colour, and a key under the tools names each directorate beside its colour, so the colour explains the structure. No helper text added. Walk (`_xfer/overnight-20261004/b33/`, 24/24 at 1280 and 390, by keyboard) |
| AM7-15 | View in Org Chart on every profile | ORG-3 | **Built 5 Oct 2026 (BATCH-33).** Every profile (#/person/…) has **View in Org Chart** beside Email, opening the chart around that person: their card chosen and its relationships named. Somebody with no placement gets the overview and "This person has no placement on the chart yet. Their roster title and directorate decide it." A person with two lines gets one card naming both (Choice under AM7-7). Walk (`_xfer/overnight-20261004/b33/`, 24/24 at 1280 and 390, by keyboard) |
| AM7-16 | Instagram and LinkedIn on profiles | — | **Built 5 Oct 2026 (BATCH-34); the import is his step:** icons beside Email with their own names ("Instagram profile", "LinkedIn profile"), left out when there is no valid link, opening the profile in a new tab; a member adds, changes or clears their own under Edit Links (`saveMyLinks`, tier user, own row only, both halves); both halves accept only a handle or an address on instagram.com / linkedin.com/in and store the profile's own address; the roster upload keeps a valid link as typed (so an exported roster comes back unchanged) and serves only the profile's own address, names a row whose link is on neither site, and never writes over a link the member set (`linksSelfAt`), saying so. Choice: the privacy notice already covers showing them — §2C lists "social-media handles, professional-profile links", including ones "provided by an administrator from an approved roster", and §5A says profile and directory information "may be visible to other authenticated users" — so imported links show too and no notice sentence was drafted. **Blocked:** the roster worksheet could not be read — the Google Drive connector refused to connect (an auth error) — so nothing was imported; a CSV export of its email, Instagram and LinkedIn columns, uploaded through Admin › People › Import, imports them. Suite `suite_social` 19/0; walk b34 |
| AM7-17 | Chart buttons in the People header — replaces ORG-1's placement | ORG-1 | **Built 5 Oct 2026 (BATCH-33) — replaces ORG-1's placement.** Org Chart and Organizational Design are the People page's header actions (`pageHead`'s action group), reachable without opening anything; they are gone from above Who to contact. Walk (`_xfer/overnight-20261004/b33/`, 24/24 at 1280 and 390, by keyboard) |
| AM7-18 | Graduation Information and management controls near the top (People admin view) | — | **Complete 5 Oct 2026 (BATCH-34):** Graduation Information and the roster's toolbar (Export roster CSV, Save one person, Open one person, and the ✨ at its end) are one group above the roster, the card and its bar one unit; same ids, keys, handlers and permissions. Walked at 1280 and 390: the export downloads, the ✨ opens Add an Account, nothing scrolls sideways |
| AM7-19 | Change History shows only real changes — extends CH-7 | CH-7 | **Complete 5 Oct 2026 — published in BATCH-25 (628b38a).** The check failed twice before it passed, both times in its own cases: the Mock's twins were evaluated without `fmt` (a crash), and "clearing a field" cleared the required location, so it measured the refusal; the case now clears who an event is for, and a refused save writing no row is a case of its own (p5_editlog 131/0, `_xfer/overnight-20261004/b25/`). **Built 5 Oct 2026 (BATCH-25).** The row's summary now comes from what really changed: `changedPaths()` and `changeSummary()` in `netlify/lib/editlog.mjs` (twins `editChangedPaths` and `editChangeSummary` in the Mock) compare the record as it stood (`_log.prev`) with what was recorded after, flattened to paths, a wrapper unwrapped, an empty value equal to a missing one, the bookkeeping stamps never counted — the same comparison Change History draws its lines from. A save that changed nothing says "Saved with nothing different from before."; with no record as it stood, the summary names the fields sent and the screen says "Previous value was not recorded." — nothing invented. **Event saves record the event AS SAVED** (`_log.next = saved`, both halves), so the log compares saved with saved instead of with every field the form sent. **Choice:** keys are compared over what was recorded after, not their union, because many actions record a whole object before and only what they sent after; a full-record save like an event keeps cleared fields as empty values, so a removal reads as a change from the value to empty. Cases in `ops/p5_editlog.mjs` (runs only through `node ops/check.mjs`): the two halves over seven hand cases, and on the real function a new event (no previous value), one field edited, a no-change save and a cleared field |
| AM7-20 | Keyboard play across both games — extends AM4-4 / AM4-5 | AM4-4, AM4-5 | **Badger Compass half published 5 Oct 2026 (BATCH-26, f002282); Who's That Badger? half built (BATCH-27).** BATCH-27: the handler is now one for both games (`GAME_KEYS` in app.js — each game names its dialog, pane, Check, Next, answers and groups; `gameKeysHTML` lists the keys in both How It Works), so a digit picks a face, or the first unanswered row's detail on a face-to-detail question, and everything below applies to both. **Defect found by the walk and fixed: Escape out of Search opened over a game also closed Who's That Badger? and asked Badger Compass to leave the round** — the site's Escape handler closed Search without `preventDefault`, so the key's own close request fell on the pop-up underneath; it now stops there ("the top layer answers Escape, and only it"). Walk (`_xfer/overnight-20261004/b27/`, 1280 and 390): three rounds by keyboard; a held Enter checks once; a separate Enter goes on; Search over the game takes 1, 2 and Space and Escape closes Search alone; ? shows and hides the keys; Ctrl+1 picks nothing; with the editor open on the game's page 1 and Enter do nothing; How It Works lists the keys. BATCH-26: one document-level handler (app.js): 1–9 pick that answer or that turn of a conversation, the arrows move between answers, Space picks the one in focus, Enter checks and a separate Enter goes on — Next also ignores a press within 700ms of the check — and a held key's repeats are swallowed inside the game, so a focused button is pressed once. Nothing is taken while somebody types in a field, while the page editor is open, or while another pop-up (Search, the leaderboard) is over the game; anything with Ctrl, Cmd or Alt is the browser's. ? shows and hides the keys; How It Works lists them. Maps, matching and ordering keep AM4-5's keyboard alternatives. Walk (`_xfer/overnight-20261004/b26/`, 1280 and 390): two whole rounds by keyboard; a held Enter checks once and the verdict stays; a separate Enter goes on; "/" opens Search and 1, 2 and Space go to Search; Ctrl+1 picks nothing; digits, Enter and ? typed in Build a Referral's text box type; with the editor open 1 and Enter do nothing to the game |
| AM7-21 | Both game tutorials — extends AM4-8, and Who's That Badger? (WTB-20) | AM4-8, WTB-20 | **Complete 5 Oct 2026 (BATCH-36):** Badger Compass's practice round is five steps — starting and picking up a round (Play, Choose a Mode and Mix It Up, Continue or New Round, Review when due), knowing a resource, Learn First and your own experience, one question answered by tap or by key (1 to 4, Enter checks, Enter goes on) with its feedback and Second Look named, then points against progress and where things are (Explore, the Leaderboard only while it is on, Settings, How It Works). Who's That Badger?'s first-play tour is eight steps over the real controls: starting and the mode list, picking up a round, a practice question built in the browser from the game's own faces (by tap or by key, feedback naming the person), then settings, the boards, the shop and Ways to Earn only while each is on, and How It Works with the keys. Both skippable at every step and replayable (How It Works; Settings › Replay Tutorial); both marked in the browser and sent nowhere. **Proved on the server's own ledger** (local copy): every request during both tutorials was a read or a saved preference (compassBoard, memberBadges, myRewards, peopleQuizBoard, badgeCatalog, savePref); points, coins, the day's allowance and Compass progress identical before and after (`_xfer/overnight-20261004/b36/server-ledger.json`). Walk b36 36/0, 1280 and 390 |
| AM7-22 | The general intranet walkthrough — extends the `WALK` spotlight tour | AM7-1–21 | **Complete 5 Oct 2026 (BATCH-37):** the stops as the site is now — navigation, search, events, shoutouts, arranging Home, training, the Resource Finder, **Badger Compass** (where it is on), **Who's Who** (the People page and its Org Chart door), reporting a concern, **Your Profile** (biography, and Instagram or LinkedIn under Edit Links), My Account, **Who's That Badger?**, and where the walk starts again; a director walks on to the Admin Panel and the Edit button. A stop this account cannot see is skipped (Compass off, no profile). **Not a blocking overlay:** shown non-modally, only its card takes the pointer, Escape ends it at the document. **It never interrupts editing or a game round:** an unasked walk waits while either is under way, and one already open steps aside — recording nothing — the moment somebody starts editing or opens a game, offering itself again when Home next paints. Dismissal and replay as before (the flag written only when somebody ends it; My Account and Help start it again). Choice: the soft dim stays, letting the pointer through; the Directorate Pages stop went (the navigation stop covers it) to keep the walk to 14 stops for a member, 16 for a director. Walk b37 32/0 — member and director, 1280 and 390, by keyboard |
| AM7-23 | Org chart setup wizard — extends ORG-5 (the shared wizard component) | ORG-5, AM7-10 | **Complete 5 Oct 2026 (BATCH-34):** Set Up the Org Chart, the ✨ at the end of Admin › Org Chart's bar, on `BSI.components.wizard`: Structure (positions kept when empty; directorates drawn as a team), Reporting (his defaults stated — a developer changes them, docs/ORG-CHART.md — and each directorate's Director chosen), Facilitators (coordination links on or off, one added), Exceptions (each set one on or off, one added with its scope and second line), Presentation (the design's boxes confirmed), Review. It starts from what is set, sends only what differs in ONE `adminOrgSave` at the version it opened on, and the review asks that save first (`preview: true`, both halves: same checks and refusals, what moves on the chart, nothing written, no Change History row). Cancel sends nothing. The full form gained the team choice the wizard has (Drawn as a team around). Choice: Advisors and Partners stay on the full form — entries about people, not setup. Suite_org adds the preview and `orgMovesM` parity; walk b34 58/0 at 1280 and 390 |
| AM7-24 | Person-specific reporting exceptions — extends ORG-2 | ORG-2 | **Built 5 Oct 2026 (BATCH-32) — on ORG-5's exceptions, which already held one person's line apart from their position's.** Precedence: an exception beats the defaults; several lines (shared or secondary) are allowed; self-reporting and loops are refused. Survival: the stored exception is applied again on every read, so a roster import or a recalculation never drops it. Turnover: an exception for one holder lapses when somebody else holds the position, is flagged, and the successor gets the default. New: each line shows a maintainer whether it is **Automatic** or an **Override** (the details panel), and a save is refused only for a problem it brings. `ops/suite_org.mjs` covers each — precedence, survival through an import and a recalculation, the refusals, the lapse on a vacated position — both halves, and on the real function. |
| AM7-25 | A chart that is easier to understand — extends ORG-3 | ORG-3 | **In part, 5 Oct 2026 (BATCH-32, BATCH-33):** reporting, shared lines, the team and coordination are drawn differently and named in the legend (BATCH-32); a focused first view around the member with detail on demand (AM7-7); the list says every relationship in words — "Reports to …", "Works with …, as a team", "Coordinates with …". Lines other than reporting appear for the chosen card unless Show All Relationships is on, so the default view crosses none. The layout pass is amendment 10 (AM10-1 to AM10-6), **Complete 5 Oct 2026 (BATCH-35)** — **AM7-25 Complete** |
| AM7-26 | From a chart node to the profile — extends ORG-3 | ORG-3 | **Built 5 Oct 2026 (BATCH-33).** A chosen card's details have **Open Profile**, a separate action from choosing (a card press) and expanding (its + button); there is no dragging. Coming back — opening the chart again in the same visit to the site — restores the same card, zoom, open branches and scroll. Walk (`_xfer/overnight-20261004/b33/`, 24/24 at 1280 and 390, by keyboard) |

# AMENDMENT 8 OF 5 OCTOBER 2026 (13:05 CHICAGO) — GAME MODES, QUESTION QUALITY AND VARIETY

**Source:** `_xfer/overnight-20261004/addendum-8-20261005.md`, approved by Nicholas on 5 Oct 2026; covers Badger Compass
and Who's That Badger?; continues the run. **Built with** AM7-3, AM7-4, AM7-20 and AM7-21 where they touch the same
screens, so each screen is redesigned once. **Settled and standing:** shared points and one wallet, each award once;
caps, boosts and duplicate protection; the bottom-right Edit button; Combined / All time; super admins approve
questions, locations and referral orders; scored ordering uses provider-documented steps only; reformatting a scenario
never creates new retention evidence or a second reward. **Extends:** AM4-4, AM6-5, BC-05, BC-07, BC-12.12, BC-13, BC-14,
BC-15, WTB-7, WTB-14 and WTB-23 — each carries a note naming the AM8 item.

| ID | Item | Depends on | Status |
|---|---|---|---|
| AM8-1 | Every mode is a choice of its own, in both games — extends AM4-4, BC-07, WTB-14 | AM7-4 | **Badger Compass half published 5 Oct 2026 (BATCH-26, f002282); Who's That Badger? half built (BATCH-27).** BATCH-27: Who's That Badger?'s start screen keeps Play 10 and Quick 5 and adds Choose a Mode, which lists Your Question Mix (the types chosen in Settings), Mix It Up, each question type as its own mode (Names, Directorates, Leadership Roles, SPILL, Class Year, Biography and Major — every kind that asks about that type alone, either way round), Find the Face, Mystery Badger (Who Am I? clues — This Week when it is the week's mode, and then it counts for the week), and the week's Treasure Trail or Relay while it is the week's mode (`PQ_MODE_LIST`, `pqPickRound`). **Choice:** as in Compass, a type the member switched off in Settings or the roster cannot ask is left out; the weekly card stays as well, optional. Each round declares the types it asks, so the server's existing rule — every answer one of the declared types — holds, and the coin rate shown before the round is the rate it pays (a single type pays the variety factor's single-type rate, which is what WTB-21 already says). Walk (`_xfer/overnight-20261004/b27/`): every listed mode started from the list by keyboard at 1280 and 390, every question of that type, Find the Face all pick-the-face, Mystery Badger all clues, Mix It Up no type twice in a row; each still chosen after a reload. BATCH-26: Choose a Mode lists every mode by itself, each with a name and one line (all keyed): Mix It Up, Quick Practice, Review, Adventure, each activity type as a mode of its own (`t:quick`, `t:map`, `t:match`, `t:sort`, `t:order`, `t:referral`, `t:route`, `t:missing`, `t:detective` — `CP_TYPE_MODES`, `cpIsMode` in netlify/lib/compass.mjs, twin `cpIsModeM`), then the BC-07 modes. The week's mode carries a This Week chip and stays optional. **Choice:** Compass has no per-mode switch in Recognition; the switch-offs it has are a member's own activity-type choices, so a mode with nothing to play — switched off by the member or without content — is left out of the list, except the member's own chosen mode, which stays so the start screen's "nothing ready" has its answer. Found by the walk and fixed: with no mode featured, Quick Practice (id "") carried the This Week chip. Walk: every listed mode started from the list by keyboard at 1280 and 390, every question in a type mode of that type, each mode still chosen after a reload |
| AM8-2 | The player's choice holds, and Mix It Up adds variety — extends AM6-5, BC-07, WTB-14 | AM8-1 | **Badger Compass half published 5 Oct 2026 (BATCH-26, f002282); Who's That Badger? half built (BATCH-27).** BATCH-27: choosing a mode saves `pqMode`; Play 10, Quick 5 and the end screen's Play Again ("Play Again: Names") play it, and a round from the week's card plays that again. Mix It Up (`pqMixRound`): the member's types the roster can ask, in turn from the type after the last question answered, never twice in a row while another type can give a question (the same rule as `cpMixOrder`, here in the browser because this game builds its rounds in the browser; the server checks every answer against the round's declared types). A chosen mode with nothing to play says so — Play waits, Choose a Mode shows it marked Your Mode with "Nothing to play yet" — and a chosen kind with fewer questions than asked says so on its first question. **Choice:** "the server suite proves 30 consecutive questions" cannot apply as written to Who's That Badger?, whose questions are built in the browser; the walk proves it instead — thirty consecutive Names questions over three rounds by keyboard at 1280 and 390, each stored once — and the server's declared-types rule refuses any answer outside the round's types. Mix It Up over three rounds of five: no type twice in a row, across rounds, at least four types. BATCH-26: choosing a mode saves `cpMode` (a stated preference) and Play, and the end screen's Play Again, play it until another is chosen — found by the walk and fixed: Play Again had started a plain round. Mix It Up (`mix`): `cpMixOrder()` goes round the types with content in turn, starting after the type of the member's last answer, and skips a repeat while another type has something, within a round and across rounds (both halves, twin `cpMixOrderM`). A chosen kind that ran out says so — "{mode} has nothing ready for you right now." — with Mix It Up and Choose a Mode, and never switches by itself; a shorter round says so on its first question (`cpShortOf`, twin `cpShortOfM`: only an activity type, Mix It Up or a list mode is ever short). Suite on the real function (`suite_compass` 226/0, `b26/suite-compass.log`): 30 consecutive questions over six rounds of Quick Questions all Quick Questions; Mix It Up over three rounds, 15 questions, no type twice in a row across rounds and at least five types; Choose Your Route short, then empty with `short`; Adventure never short; the twins agree with the server on every case |
| AM8-3 | A question-quality audit, then fixes — extends BC-13, BC-14, BC-15, WTB-7 | BC-14, BC-15 | **Built 5 Oct 2026 (BATCH-30).** `tools/audit_compass_bank.py` audits every Badger Compass question and makes the rewrites that can be made from the catalog alone; `node ops/compass_stamp.mjs` then gives each rewritten question a new version, so it reads draft until a super admin approves it again (BC-14) — nothing was approved here. **Counts — Badger Compass, 473 questions audited (all drafts in the file; any live approvals are of version 1), 224 flagged:** giveaway word 113 (the right answer repeats a distinctive word of the resource's name and no wrong answer does); implausible distractors 170 (every wrong answer from a different catalog category — the generator's own rule until now); length giveaway 39; names itself (trivial) 13; trick wording 0; several defensible answers 0; unsupported facts 0 (every question has its `ev`); duplicate options 0. **Rewritten: 142** — every "What does X help with?" question so flagged now has three wrong answers from other resources in its own category, each that resource's own `what`, of similar length, none nearly the same as the right answer, none safety-sensitive, each named in the evidence; each "How could someone start with X?" question flagged for length now has three other resources' own first steps of similar length, none naming its resource. All 142 are version 2 and draft. **No wrong answer brings a contact address or number with it:** a resource whose catalog card holds one is not used as a distractor, because the server's copy of the bank carries the card of every resource a question cites — found when the commit guard refused a rewrite that would have shipped a new office address; the guard was left as it is. **Retired: 0.** **Left for a person: 50** that have too few believable wrong answers in their category without contact details (mostly food pantries and transport), and 65 more still flagged after the rewrite — chiefly purpose questions whose name says what they do ("Writing Center" → writing), which new distractors cannot fix: the honest fix is rewording or a different question, and a reworded catalog sentence is an author's call. Every id is in `_xfer/overnight-20261004/b30/` (`am83-audit-before.json`, `am83-fix.txt`, `am83-audit-after.json`). **Who's That Badger?** — six question types and their four forms audited in the browser's builders; member data untouched. Found: Directorate and SPILL choices came in a fixed list order, so a given person's right answer always sat in the same place (now placed by AM8-4's sequence); class years are kept in order on purpose, the right one's place already random. Names: near faces (same directorate or year) first, one in three from anywhere; abbreviated names only when they point at one face; SPILL never shows two right answers; Find Everyone needs three right faces — no change needed. Suite (`suite_compass`, `b30/suite-compass.log`): every revised question is a new version and a draft, each wrong answer of a revised purpose question is another resource's `what` named in its evidence, one right answer and no option twice; the BC-14 cases already prove a new version reads draft and that drafts never score unless a super admin says so. |
| AM8-4 | Less repetition — extends BC-05, WTB-23 | AM8-2 | **Badger Compass half published 5 Oct 2026 (BATCH-28, ae58211); Who's That Badger? half built (BATCH-29).** **BATCH-29 — Who's That Badger?:** the same window, its own setting with the same default and the same reason (`lookback` in the quiz's economy settings, Admin > Recognition > Shop and Coins > Repetition: "Rounds before a person comes back", "Days before …"; `econOf` and its twin `pqEconOf`, the Mock's save). The board now carries `recent` — the people this member was asked about inside the window, read by the server from the member's own answers (`recentSubjects` in netlify/lib/economy.mjs, twin `mockPqRecent`; at most 31 days read) — and the window itself; the browser, which builds this game's questions, asks about none of them, and none asked in this page's rounds (memory only). **Choice:** Practice Missed and the Daily Challenge are the member's own choice and exempt, as Review is in Compass. Found by the walk and fixed: the builder's old "one face once a round where the deck allows it" let a face repeat inside a round after 250 tries once the roster ran low; inside the window it is now strict, and a round that cannot be filled is shorter and says so — the usual round included. The right answer's place: one sequence per page, each block of four using every place once in a salted order (`pqNextSlot`, `pqPlace`); a Choose All line-up is shuffled as before. No line-up or answer set twice in a session (`pqSetKey`). Server cases (`suite_peoplequiz` 275/0, `b29/suite-peoplequiz.log`): the window's arithmetic (three rounds and a day; the last round; nothing), its default and its bounds, and on the real function a window of one round holding back only the last round's person, the default holding back everyone asked today and never the player, and a window of nothing holding back nobody. Demo walk (`b29/b29-walk.txt`, 1280 and 390): Names rounds by keyboard until the roster ran out, nobody asked twice, every shorter round saying so, then Play Again saying there was nothing ready; no line-up twice; 50 single-answer places within the margin; Repetition shown and saved. **BATCH-28 — Badger Compass:** Read from the member's own attempts only — nothing new is recorded and nothing about what was merely shown. **The look-back window** (`lookback` in Badger Compass's settings, Admin > Recognition > Badger Compass > Settings: "Rounds before a question or resource comes back", "Days before …"; both halves, `cpSettingsOf` / `cpSettingsOfM`): **default three rounds and one day. Why:** one day is the rule members already had (nothing answered in the last day came back), so the default changes nothing they could notice except that it now also covers the task, the resource and the wrong answers; three rounds keeps a resource from returning in the next rounds of a long sitting, and is as much as a narrow mode (Choose Your Route has three conversations) can give up before it runs dry and says so. Inside the window (`cpWindowOf`, twin `cpWindowOfM`) the picker serves no question again, no other wording of the same task (`scn`), none of its resources (unless the member chose to practise that resource by name), and no question whose set of wrong answers (`cpDistractorKey`, by text) was shown — channel questions share sets, so they now spread out. One question per resource and one per distractor set in a round. **Spaced review stays separate:** a due review keeps its schedule (the existing intervals) and waits out only the round after the one it was answered in; Review chosen by the member does not wait; Refresh Week, a look back the member chose, waits out the last round only. **Found and fixed:** Review and New were topped up with "more" questions from anywhere, so a member who chose Review got other questions; Review now gives what is due and nothing else, and the final "then from anything" fill — which ignored what was recent — is gone: a round that cannot be filled is shorter and says so (`cpShortOf` now includes the usual round). **The right answer's place** (`cpRoundSlots`, `cpPlaceOptions`, twins): single-answer questions continue one sequence per member across rounds, each block of four taking every place once in a salted order; wrong answers in a salted order; a refresh shows the same order. **Margin recorded: over 50 consecutive single-answer questions no place above its fair 25% by more than 4 points (29%)** — simulated over 2,000 members the worst was 28%; the suite measured 12/13/13/12 shapes. **Choice:** approved wrong answers are not swapped at serving time — that would change approved content without approval (BC-14); the window keeps an identical set from coming back instead, and AM8-3's audit is where weak distractors get rewritten. Server cases (`suite_compass` 243/0, `b28/suite-compass.log`): the window's arithmetic; a shared scenario held with its question; a review waits only for the next round; 10 + rounds of Quick Questions in one day with no question, task, resource or distractor set twice; 50 single-answer places within the margin; a refresh shows the same order; Review empty with nothing due; the usual round brings back none of the day's resources; the window is a cleaned setting, and set to nothing the questions come back (so it is the window that held them); Choose Your Route short then empty, never filled. Demo (`b28/b28-walk.txt`, 14/14 at 1280 and 390): the same rules through the Mock, and the two fields shown with their defaults and saved |
| AM8-5 | Fold the work into the existing screens — with AM7-3, AM7-4, AM7-20, AM7-21 | AM8-1, AM8-2, AM7-4 | **Badger Compass half published 5 Oct 2026 (BATCH-26, f002282); Who's That Badger? half built (BATCH-27):** Choose a Mode on the start screen beside Play 10 and Quick 5, and on the end screen; the ran-out message on the same error line; the mode list is the one chooser (the weekly card is the week's mode, featured, not a second list). BATCH-26: the mode list, Mix It Up and the ran-out message are the redesigned start screen's Choose a Mode and its error line — the one chooser; the old "More Ways to Practice" list became it, and Adventure's separate button joined it. The keys cover the list (each mode's Play is a button) and Mix It Up. Who's That Badger?'s start screen next (BATCH-27); the tutorials with AM7-21 |
| AM8-6 | Verification across several rounds, both games — extends BC-12.15 | AM8-1–5 | **Complete 5 Oct 2026 (verified on af0e606, the demo and a local copy of the server; `_xfer/overnight-20261004/am86/`, 25/25).** **Badger Compass**, both places alike: with drafts *off* no draft is served (every question in the file is a draft; approvals live in the database); with drafts *practice*, five consecutive rounds of Mix It Up (5,5,5,5,5 — twelve formats: name-purpose, place, place-reverse, pairs, sort, order, referral, route, missing, detective, channel, need-resource) and five of Quick Questions (5×5 — name-purpose, channel, need-resource, check): no question, scenario or resource twice, no set of wrong answers twice; right answer's place 2/3/1/2 (Mix) and 4/5/5/5 (Quick); every answer accepted and **every draft answered paid nothing — no points, no coins**. A first pass showed repeats in Mix It Up; they were the probe's own refused answers (a sort, an order, a route and a referral each take their own answer shape, and an answer refused records no attempt), not the game — with each kind answered in its shape, none. **Who's That Badger?**: five rounds of Mix It Up (10×5; on the demo name, directorate, role, SPILL, biography and year, both directions; on the server name, directorate, role and SPILL) with nobody asked about twice inside the window and no line-up of people twice (a face question's choices of directorate or year are a vocabulary of a few values and come round again: 3 and 11); Names for a second player: on the server's 60 faces five full rounds (10×5), on the demo's 50 four rounds (10,10,10,8) and then "Names has nothing ready for you right now" — never a repeat. **Thirty served Compass questions read and graded** (clarity · distractors, 3 good, 2 fair, 1 fails): 18 sound on both; six channel questions fair on clarity ("How can people use Stopping classes for the whole semester?" reads oddly when the resource is a task: ch-memorial-union, ch-disability-cultural-center, ch-psychiatric-services, ch-stopping-classes-for-the-whole-semester, ch-multicultural-student-center, ch-find-a-volunteering-opportunity); **six fail on distractors**: np-free-meeting-rooms-for-student-groups, np-uhs-trans-gender-diverse-health, np-student-bus-pass-program, np-badger-supports-housing-hub and np-badger-volunteers (the resource's own name gives the right answer away; two also with wrong answers from other topics), and ck-student-health-insurance-plan (strawman wrong answers). All six are drafts, never served in scored play; they are left for a person to rewrite — the audit could not rewrite them from the catalog without a fact (addendum 9, rule 6). **Drafts:** a reworded question takes a new version and reads draft until approved for that version (suite_compass BC-14 cycle; the 142 AM8-3 rewrites each a new-version draft). Suites in the BATCH-36 check: compass 246/0, people quiz 275/0 |

## AM8-6 · Verification across several rounds, both games — extends BC-12.15

**Ruled Keep, 15 November 2026 — recommendation accepted.**

### Why
Variety and quality only show across several rounds.

### Build
1. In both games, on the demo and the real local server: at least five consecutive rounds in a chosen mode and five with Mix It Up, recording the modes served, repeated questions, people or resources, distractor overlap and answer-position counts.
2. Thirty served questions read and graded for clarity and distractor quality, grades and failures written here with question ids.
3. Revised questions confirmed to sit in draft until approved; the server never serves a draft in scored play.

### Accept
- `ops/suite_compass.mjs`, the people-quiz suite, `node ops/check.mjs` (and `--browser` where edit mode or the editor changed) to their final lines; published in checked batches and verified live.

### Files
`ops/suite_compass.mjs` · `ops/suite_peoplequiz.mjs` · probes

### Lane
CAREFUL — evidence.

# AMENDMENT 10 OF 5 OCTOBER 2026 (17:55 CHICAGO)

**Source:** `_xfer/overnight-20261004/addendum-10-20261005.md` — org chart connectors and reporting branches; approved by
Nicholas on 5 Oct 2026. **Built with** the other org-chart work (AM7-8, AM7-13, AM7-23, AM7-24, AM7-25, ORG-3, ORG-4) and
before the run leaves the org chart (his message after addenda 9 and 10). It **is** AM7-25's "layout pass for spacing
and fewer crossings at the widest level", now specified. **References, in order of authority:** (1) current reporting
assignments and approved exceptions decide where each person goes; (2) the approved slide
(`_xfer/overnight-20261004/addendum5/organizational-design-rev-20260312.png`) decides the visual structure; (3) where they
disagree about a person the data wins, about a line's shape the slide wins. **One supersession:** AM7-13 recorded Lead
Peer Facilitator ↔ Peer Facilitator as many-to-many coordination; this amendment draws Peer Facilitators beneath the
leads they report to, as reporting. AM7-13's many-to-many data is kept; only the drawing and the label change. A
facilitator whose stored data cannot say which leads they report to stays where they are and is named in the
end-of-run report — never guessed.

| ID | Item | Depends on | Status |
|---|---|---|---|
| AM10-1 | Peer Facilitators sit beneath the leads they report to — extends AM7-13, AM7-25 | AM7-13 | **Complete 5 Oct 2026 (BATCH-35):** a facilitator by role with a lead reports to the first of their leads (both halves, `orgResolve`/`orgResolveM`), and a lead's facilitators stack in that lead's column under a spine. Found by the walk and fixed before commit: a Director or coordinator who also facilitates was being drawn under a lead — placement is for facilitators by role only, the others keep their own line and their link stays coordination. A facilitator with no lead stays where the rules put them. Walk b35 at 1280, 768 and 390, dialog and full screen |
| AM10-2 | Short, right-angle connectors that attach to what they connect — extends AM7-25, ORG-3 | — | **Complete 5 Oct 2026 (BATCH-35):** one SVG layer of horizontal and vertical segments measured from the laid-out cards (`orgDrawLines`) replaced the CSS elbows and every curve; drawn under the cards; a stacked branch hangs from a spine, a row from a bus, the Executive Director's side-attached associate directors join across one short spine, and a parent right of its column (that card, on a phone) goes down, across and down. Redrawn on every paint, zoom, branch, full screen and resize (a ResizeObserver that re-lays out when the width crosses the narrow line). The probe walks every segment: horizontal or vertical, both ends on a card edge or a bus, crossing no card — zero failures at 1280, 768 and 390, dialog and full screen, and after a live resize 1280→390→1280 |
| AM10-3 | A facilitator who reports to several leads appears under each, as one person | AM10-1 | **Complete 5 Oct 2026 (BATCH-35):** a facilitator with two leads is one node naming both (`leads`, both halves, suite_org); the chart shows the person under each lead, both cards labelled "Also reports to …" and opening the same profile; the roster and the chart's data hold one record; the details panel lists both leads and the list says "Reports to A and B" |
| AM10-4 | Reporting lines look different from working-together lines — extends AM7-25 | AM10-2 | **Complete 5 Oct 2026 (BATCH-35):** the only lines are reporting lines; a team, a coordination link not drawn as reporting, and a typed second line are labelled chips on the card, shown for the chosen card and its counterparts or with Show All Relationships, and named in the legend. The default view shows no chip; Show All adds chips only and the segment probe stays clean; turning it on keeps the chart where it was |
| AM10-5 | Nothing already built is lost | AM10-1–4 | **Complete 5 Oct 2026 (BATCH-35):** the BATCH-32 (20/20), -33 (24/24) and -34 (58/58) walks rerun green on the new chart; an exception saved in Admin is in its new place at the next opening, the lines clean around it |
| AM10-6 | Verification at real sizes | AM10-1–5 | **Complete 5 Oct 2026 (BATCH-35):** walked at 1280, 768 and 390, dialog and full screen, by keyboard with reduced motion and through a live resize; at 1280 the Director of Development's whole branch fits (three or more same-title reports with nobody under them stack under a group header); at 390 every branch stacks with its connectors; no sideways page scroll; every card named. Screenshots in `_xfer/overnight-20261004/b35/`, read |

# ADDENDUM 9 OF 5 OCTOBER 2026 — THE SWEEP

**Source:** `_xfer/overnight-20261004/addendum-9-20261005.md` (14:12 Chicago), with **his rulings of 14:50** at its end, which win over its Part E: SWP-58 (AUTHZ-2) and SWP-59 (AUTHZ-5) are built in Batch 1; the seasonal themes (SWP-54 to SWP-57) and the fifteen new checks (SWP-37 to SWP-53) stay held, `overnight: no`. Evidence: `_xfer/sweep-20261005/` (A–D `-result.tsv`). Items already in this file (Parts A and B, and Part D's Q37, Q39, Q16, BLK-NOTIF, BLK-PAY, Q5, Q6) carry a dated **Sweep, 5 Oct 2026** line in their own section instead of a duplicate here. **Order:** finish amendments 7 and 8 (and amendment 10 with the org chart); then Part B Batch 1; then Part A; then Part B Batches 2 to 7. **Every item is re-verified against the code before it is built**; one already true is marked Complete with the commit or file:symbol that confirms it. The addendum has no Part C; Part D is folded here, held, as its own text says. Parts D and E go in the end-of-run report, grouped as the addendum groups them.

**Reduction note, 11 Nov 2026:** the completed sweep items' full texts and evidence paragraphs are preserved in `Admin/_archive/QUEUE-before-reduction-2026-11-11.md` and `_xfer/sweep-20261005/`; the table above keeps their one-line outcomes, and they are listed in this file's Retired section. Open and held items keep their full text below.

| ID | Item | Batch | Status |
|---|---|---|---|
| SWP-1 | Forgot-password and first-account setup have no per-network ceiling | Batch 1 | **Complete 5 Oct 2026 (BATCH-38)** — full evidence in the archived copy. |
| SWP-2 | Restore writes any safe-looking key back, not only the keys a restore point is meant to hold | Batch 1 | **Complete 5 Oct 2026 (BATCH-38)** — full evidence in the archived copy. |
| SWP-3 | Database has no shape checks: JSON-object CHECKs, events id match, sessions.tier, progress.year | Batch 1 | **Complete 5 Oct 2026 (BATCH-39)** — VALIDATE run on live 16 Oct 2026 (AM12-11). Full evidence in the archived copy. |
| SWP-4 | 28 places write to a key built at run time without an allow-list check | Batch 1 | **Complete 5 Oct 2026 (BATCH-40)** — full evidence in the archived copy. |
| SWP-5 | Hiding a link sets a toggle, not an absolute state, so a repeat call can flip it | Batch 1 | **Complete 5 Oct 2026 (BATCH-38)** — full evidence in the archived copy. |
| SWP-6 | photo:merged rows are never purged | Batch 1 | **Complete 5 Oct 2026 (BATCH-39)** — full evidence in the archived copy. |
| SWP-7 | Three sanitisers (sanitizeHTML, plainOnly, edf/edfb) still exist side by side | Batch 1 | **Complete 5 Oct 2026 (BATCH-39)** — full evidence in the archived copy. |
| SWP-58 | Training plans stay inside the director's own directorate (AUTHZ-2) | Batch 1 | **Complete 5 Oct 2026 (BATCH-39)** — full evidence in the archived copy. |
| SWP-59 | A hidden module cannot be opened by its address (AUTHZ-5) | Batch 1 | **Complete 5 Oct 2026 (BATCH-39)** — full evidence in the archived copy. |
| SWP-8 | Compliance sub-nav lists Overview twice | Batch 2 | **Complete 6 Oct 2026 (already true, verified in the demo)** |
| SWP-9 | Instagram embed height | Batch 2 | **Complete 6 Oct 2026 (already true, measured)** |
| SWP-10 | Catalog still shows Summer 2026 hours and limits text in aka | Batch 2 | **Complete 6 Oct 2026 (Batch 49) — in the repo's catalog** |
| SWP-11 | Events month view state leaks between visits | Batch 2 | **Complete 6 Oct 2026 — intended, and recorded so** |
| SWP-12 | Hash links with query parameters | Batch 2 | **Complete 6 Oct 2026 (Batch 49)** |
| SWP-13 | Members see a reference id only on the crash screen, not on ordinary errors | Batch 2 | **Complete 6 Oct 2026 (Batch 49) — with a Choice** |
| SWP-14 | Loading text boxes remain where the shimmer was meant to reach | Batch 2 | **Complete 6 Oct 2026 (already true)** |
| SWP-15 | Business reorder key | Batch 2 | **Complete 6 Oct 2026 (already true)** |
| SWP-16 | Roster rows missing area and biography | Batch 2 | **Complete 6 Oct 2026 (already true)** |
| SWP-17 | Payroll address as literal in help.json and jobaids.json; style bucket storing [object Object] | Batch 5 | Open |
| SWP-18 | gates/measured.json still holds retired verify_v8_checks, dated 2026-07-31 | Batch 6 | **Complete 6 Oct 2026 (AM12-15, Batch 5)** — full evidence in the archived copy. |
| SWP-19 | ops/coverage.mjs reads apps-script/Code.gs, a directory that no longer exists | Batch 6 | **Built 6 Oct 2026 (Batch 50); run by `ops/check.mjs` in every check since** |
| SWP-20 | cal_integrity case breaks a string that no longer exists | Batch 6 | **Built 6 Oct 2026 (Batch 50); cal_integrity 5/5 at AM12-15** |
| SWP-21 | cal_placeholders last case anchors on text that moved | Batch 6 | **Complete 6 Oct 2026 (AM12-15, Batch 5)** |
| SWP-22 | In-place calibration case B5 not proving what it claims | Batch 6 | Open |
| SWP-23 | One branch where a P0 and a breach occur together is untested | Batch 6 | Open |
| SWP-24 | Parity gate misreads stray action === | Batch 6 | Open |
| SWP-25 | H8 hard-wait ceiling disagrees (402 vs 434) | Batch 6 | **Complete 6 Oct 2026 (AM12-15, Batch 5)** — full evidence in the archived copy. |
| SWP-26 | GATES-5 left open in the gates review | Batch 6 | Open |
| SWP-27 | Six gate findings left open after batch F | Batch 6 | Open |
| SWP-28 | API-13 left open | Batch 6 | Open |
| SWP-29 | Four review items with no queue entry | Batch 6 | Open |
| SWP-30 | Resource build needs a CSV that is gitignored and unguarded; a clean clone cannot build | Batch 7 | Open |
| SWP-31 | pglite sits as a dev-only dependency but the function may bundle it | Batch 7 | Open |
| SWP-32 | Build and deploy doc has no section on dashboard-only settings | Batch 7 | **Complete 6 Oct 2026 (Batch 51)** |
| SWP-33 | Pre-commit hook is not installed automatically | Batch 7 | **Complete 6 Oct 2026 (Batch 51)** |
| SWP-34 | Dead /gates command and stale claims | Batch 7 | **Left 6 Oct 2026 — it edits this session's own configuration** |
| SWP-35 | Batch 0 re-key export | Batch 7 | Open |
| SWP-36 | Prairie items P1-P3 are stale | Batch 7 | Open |
| SWP-37 | Leaks gate not registered | Part D (held) | **Held — overnight: no** (Part D; his 14:50 ruling) |
| SWP-38 | Canary check not registered | Part D (held) | **Held — overnight: no** (Part D; his 14:50 ruling) |
| SWP-39 | root_honoured check | Part D (held) | **Held — overnight: no** (Part D; his 14:50 ruling) |
| SWP-40 | back_after_signout check | Part D (held) | **Held — overnight: no** (Part D; his 14:50 ruling) |
| SWP-41 | concurrency check | Part D (held) | **Held — overnight: no** (Part D; his 14:50 ruling) |
| SWP-42 | edges_text and edges_double checks | Part D (held) | **Held — overnight: no** (Part D; his 14:50 ruling) |
| SWP-43 | perf_routes and perf_linearity checks | Part D (held) | **Held — overnight: no** (Part D; his 14:50 ruling) |
| SWP-44 | tools_wired, docs_figures and cal_publish rows | Part D (held) | **Held — overnight: no** (Part D; his 14:50 ruling) |
| SWP-45 | api_headers and CSP check | Part D (held) | **Held — overnight: no** (Part D; his 14:50 ruling) |
| SWP-46 | Containment sweep never became a gate | Part D (held) | **Held — overnight: no** (Part D; his 14:50 ruling) |
| SWP-47 | Map check blind to size and line drift | Part D (held) | **Held — overnight: no** (Part D; his 14:50 ruling) |
| SWP-48 | Dialog scroll check not a gate | Part D (held) | **Held — overnight: no** (Part D; his 14:50 ruling) |
| SWP-49 | Mock STORES vs SITE_STORES twin check | Part D (held) | **Held — overnight: no** (Part D; his 14:50 ruling) |
| SWP-50 | No Home regression guard | Part D (held) | **Held — overnight: no** (Part D; his 14:50 ruling) |
| SWP-51 | No gate checks migration names; rollbacks exist only for 011 and 016 | Part D (held) | **Held — overnight: no** (Part D; his 14:50 ruling) |
| SWP-52 | Notice merge has no probe proving it | Part D (held) | **Held — overnight: no** (Part D; his 14:50 ruling) |
| SWP-53 | No canary or uptime check | Part D (held) | **Held — overnight: no** (Part D; his 14:50 ruling) |
| SWP-54 | Wire the seasonal engine into the site | Part D (held) | **Held — overnight: no** (Part D; his 14:50 ruling) |
| SWP-55 | Seasonal shared capabilities S1-S3 | Part D (held) | **Held — overnight: no** (Part D; his 14:50 ruling) |
| SWP-56 | Theme builds T2 to T8 not finished | Part D (held) | **Held — overnight: no** (Part D; his 14:50 ruling) |
| SWP-57 | F1 review of the finished themes | Part D (held) | **Held — overnight: no** (Part D; his 14:50 ruling) |

## SWP-24 · Parity gate misreads stray action === (INT-376)

**Ruled Keep, 15 November 2026 — recommendation accepted.**

### Why
Parity gate misreads stray action ===. Source: INT-376 in skill-observations/log.md 376; gates/parity.mjs:129,155,164. The sweep's reading: *NOT BUILT* — Regexes still match any action === and bound the Mock window by next match.

### Build
1. Anchor the regex to handler declarations
2. Re-verify against the code first; if it is already true, mark it Complete with the file:symbol that shows it.

### Accept
- a stray comparison does not change the parity result.

### Files
`skill-observations/log.md` · `gates/parity.mjs`

### Lane
CAREFUL — a repair to an existing check: it must fail on a deliberate break before and pass after; no new check.

**Session 17, 12 November 2026.** **Verified open; not built, and the item's literal instruction must not be applied as written.** Measured on this tree: parity's current extraction finds 304 Mock action names; the naive `if (action === "name")` anchor this item proposes finds 285. The 19 it would drop are all real handlers reached as second-or-later disjuncts of multi-action declarations (`if (action === "a" || action === "b")`, plus `&&`-guarded forms) — anchoring as written would silently unsee 19 live handlers, a worse defect than the one named. No comment or string stray affects today's extraction. The repair that preserves the item's intent is condition-span extraction — collect every `action ===` comparison inside a handler `if` condition rather than only a leading one — which changes the extraction's shape and so belongs to a session that also runs the parity calibration (`gates/cal_parity.mjs`) against it. Scoped here; the lane's remaining sessions inherit it.

## SWP-27 · Six gate findings left open after batch F (GATES-15B / 16 / 19 / 20 / 22 / 22B)

**Ruled Keep, 15 November 2026 — recommendation accepted.**

### Why
Six gate findings left open after batch F. Source: GATES-15B / 16 / 19 / 20 / 22 / 22B in _xfer/audit-20260916/WS-GATES.md; _xfer/audit-20260916/FIX-F.md. The sweep's reading: *NOT BUILT* — FIX-F left-open list; none cited in commit subjects; no queue hit; GATES-16 confirmed open earlier, others not individually re-derived.

### Build
1. Take each id from WS-GATES.md, fix or close with a reason.
2. Re-verify against the code first; if it is already true, mark it Complete with the file:symbol that shows it.

### Accept
- each one's named case fails on the old code and passes now.

### Files
`_xfer/audit-20260916/WS-GATES.md` · `_xfer/audit-20260916/FIX-F.md`

### Lane
CAREFUL — a repair to an existing check: it must fail on a deliberate break before and pass after; no new check.

**Session 17, 12 November 2026.** **Partly built** (`e5d4deb`); each of the six re-measured this session. **GATES-20 fixed** — `gates/roundtrip.mjs` no longer credits the area-card case to verify_v8, deleted in the repository cut of 18 August 2026 (`b16c67a`); the entry now records the case as covered nowhere. **GATES-22 fixed at its two named instances** — cal_coverage's "50 P1" against a measured baseline of 31 P1 (12 November 2026), and audit.mjs's "16 of the 35 registered" against 55 registered checks; both now state the mechanism and refer to MAP.md for counts, per docs/CHECKS.md's own rule. **GATES-22B fixed** — the document branch of `ops/check.mjs` took the first output line containing OK/FAIL/P1/budget as the verdict, a status line for all three scripts; it now takes the last matching line, and `--only=session-start` prints the script's tally ("docs_budget: 0 P1, 7 P2"). **GATES-15B verified open** — `gates/honest.mjs` still prints its H6c finding against ux3.mjs naming `#/resources` and `#/notice` as routes the app no longer has; both are served, so the derivation is still wrong in the filed direction, and its repair is the route-derivation work scoped at BLK-ROUTES. **GATES-16 verified open** — `ops/browser_check.mjs` still visits its addresses and asserts on a concatenated blob searched for "Unknown action". **GATES-19 partly closed** — editing and p21_motion have calibrations now (cal_editable, cal_p21_motion); ux3, p9_importtidy and suite_taxonomy still have none.

## SWP-29 · Four review items with no queue entry (B-09 / B-10 / B-11 / B-14 (RESP-001))

**Ruled Keep, 15 November 2026 — recommendation accepted.**

### Why
Four review items with no queue entry. Source: B-09 / B-10 / B-11 / B-14 (RESP-001) in archive/audit-20260916/2026-09-03/REVIEW-20260903.md. The sweep's reading: *NOT BUILT* — no queue hit; not individually re-derived in code.

### Build
1. Take each from the review text; fix or close with reason.
2. Re-verify against the code first; if it is already true, mark it Complete with the file:symbol that shows it.

### Accept
- The source item's own test; a check that fails before and passes after.

### Files
`archive/audit-20260916/2026-09-03/REVIEW-20260903.md`

### Lane
CAREFUL — a repair to an existing check: it must fail on a deliberate break before and pass after; no new check.

**Session 17, 12 November 2026.** **Two closed on evidence, two verified open.** **B-09 closed** — the wizard framework saves drafts and offers them back: `wizardDraft` machinery (4 sites in app.js) and the resume copy ("Your unfinished answers are back…") are in the shipped tree. **B-14 (RESP-001) closed** — the rig walks the tablet widths: `gates/render.mjs` takes its widths from the manifest, whose set includes 768 and 1024, and ux3 and the browser checks walk 768 explicitly. **B-10 verified open** — reset codes exist server-side (`resetCodeExpiry`, credentials of kind 'reset'), but the one writer of a reset code is `adminResetPassword`: codes are admin-issued, and no member-facing self-service request exists. Adding one is a product decision that touches the mail path; it is not taken here. **B-11 verified open** — neither "Report a problem" nor ERR-002's "Copy the details" appears anywhere in app.js; the error state carries a reference line for a member to quote but no report action, and where a report should go has never been decided.

## SWP-34 · Dead /gates command and stale claims (DOC-DEAD-CMD)

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**Left 6 Oct 2026 — it edits this session's own configuration.** The command and the two rules it names live in `.claude/`, the folder that configures Claude Code sessions in this repository; this run leaves that folder as it is. For a session that is asked to tidy `.claude/`.

### Why
Dead /gates command and stale claims. Source: DOC-DEAD-CMD in SW/.claude/commands/gates.md; .claude/README.md; rules/gates.md. The sweep's reading: *NOT BUILT* — tools/fast_gates.sh, state-docs.md, gates/README.md and five _probe files are absent.

### Build
1. Repoint or archive the command and fix the stale lines
2. Re-verify against the code first; if it is already true, mark it Complete with the file:symbol that shows it.

### Accept
- every file named in .claude/ exists.

### Files
`SW/.claude/commands/gates.md` · `.claude/README.md` · `rules/gates.md` · `tools/fast_gates.sh` · `state-docs.md` · `gates/README.md`

### Lane
SMALL — build, deploy and documents.

## SWP-35 · Batch 0 re-key export (BATCH0-REKEY)

**Ruled Keep, 15 November 2026 — recommendation accepted.**

### Why
Batch 0 re-key export. Source: BATCH0-REKEY in WORK-run.md Open work carried forward (Batch 0 re-key export). The sweep's reading: *PARTLY* — ops/override_keys.mjs present; total-editability work may have overtaken it; not in QUEUE-run.md by grep.

### Build
1. Decide if the re-key export is still needed; if so, run it and confirm every override key resolves through key-aliases.js; otherwise close it with a note.
2. Re-verify against the code first; if it is already true, mark it Complete with the file:symbol that shows it.

### Accept
- The source item's own test; a check that fails before and passes after.

### Files
`WORK-run.md` · `ops/override_keys.mjs` · `QUEUE-run.md`

### Lane
SMALL — build, deploy and documents.

**Session 17, 12 November 2026.** **Partly advanced; the decision stays open.** The Batch 0 export tool (`ops/override_keys.mjs`) is repaired and running again (`e1851b6`; recorded at BLK-EDIT V25/V26, whose item this export feeds) — its route derivation read the cut `gates/spacing.mjs` unconditionally and could not resolve the surviving gates' `...adminRoutes()` spread. A narrowed run completes clean. The full export was not run: producing the key map is the first step of the re-key, and whether to re-key at all remains the open decision at V25/V26. This item's Accept — the export runs, and the keys it writes are confirmed to resolve through the key-aliases — is met only for the first half.

## SWP-54 · Wire the seasonal engine into the site (SEAS-WIRE)

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**His ruling, 16 Oct 2026 (the waiting list, cleared):** "Hold until next year (Recommended)". Held, with SWP-55 to SWP-57.

### Why
Wire the seasonal engine into the site. Source: SEAS-WIRE in seasonal-themes/QUEUE.md (S1-S3); BUILD-STATUS.md; HANDOFF-20260913.md; season-wiring.patch. The sweep's reading: *NOT BUILT* — repo/assets/themes absent; season-wiring.patch unapplied; ACTIVE_THEME not wired in app.js; no QUEUE-run.md id for it.

### Build
1. Copy season.js/season.css and the chosen theme folders into repo/assets, apply the wiring, and prove a theme paints on Home and every page returns to the base look when the theme is off. Blocked on the DECISION rows below.

### Accept
- The source item's own test; a check that fails before and passes after.

### Files
`seasonal-themes/QUEUE.md` · `BUILD-STATUS.md` · `HANDOFF-20260913.md` · `season-wiring.patch` · `repo/assets/themes` · `app.js`

### Lane
HELD — `overnight: no`. Seasonal themes stay held (his 14:50 ruling).

## SWP-55 · Seasonal shared capabilities S1-S3 (SEAS-S1S3)

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**His ruling, 16 Oct 2026 (the waiting list, cleared):** Held until next year (see SWP-54).

### Why
Seasonal shared capabilities S1-S3. Source: SEAS-S1S3 in seasonal-themes/QUEUE.md S1-S3 (shared capabilities). The sweep's reading: *NOT BUILT* — QUEUE-run.md grep for S1/seasonal returns no open row; no code in repo for them.

### Build
1. Build the three shared pieces the engine expects (as listed in QUEUE.md) once, so every theme reuses them

### Accept
- two themes load without duplicated code.

### Files
`seasonal-themes/QUEUE.md` · `QUEUE-run.md`

### Lane
HELD — `overnight: no`. Seasonal themes stay held (his 14:50 ruling).

## SWP-56 · Theme builds T2 to T8 not finished (SEAS-T2T8)

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**His ruling, 16 Oct 2026 (the waiting list, cleared):** Held until next year (see SWP-54).

### Why
Theme builds T2 to T8 not finished. Source: SEAS-T2T8 in seasonal-themes/QUEUE.md T2-T8; THEME-REGISTRY.md. The sweep's reading: *NOT BUILT* — 11 theme folders exist in seasonal-themes/assets-themes; none in repo; no queue row.

### Build
1. Finish and review each remaining theme against THEME-REGISTRY, then register it

### Accept
- the isolation check (season-tools/check_isolation.mjs) passes for each.

### Files
`seasonal-themes/QUEUE.md` · `THEME-REGISTRY.md`

### Lane
HELD — `overnight: no`. Seasonal themes stay held (his 14:50 ruling).

## SWP-57 · F1 review of the finished themes (SEAS-F1)

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**His ruling, 16 Oct 2026 (the waiting list, cleared):** Held until next year (see SWP-54).

### Why
F1 review of the finished themes. Source: SEAS-F1 in seasonal-themes/QUEUE.md F1. The sweep's reading: *NOT BUILT* — No queue row; BUILD-STATUS shows F1 open.

### Build
1. Run the owed review of the built themes and record the result in THEME-REGISTRY

### Accept
- each theme row carries a reviewed date.

### Files
`seasonal-themes/QUEUE.md`

### Lane
HELD — `overnight: no`. Seasonal themes stay held (his 14:50 ruling).

# AMENDMENT 11 OF 5 OCTOBER 2026 (22:00 CHICAGO)

**Source:** `_xfer/overnight-20261004/addendum-11-20261005.md`, approved by Nicholas on 5 Oct 2026 — audits, speed, one games
destination, the org chart as a page, and the skills brought level. **His rulings of 5 Oct 2026, 22:00 and 22:01, carried here:**
(1) the org chart's primary presentation is a dedicated page, replacing the dialog-with-View-Full-Screen of AM7-7, AM7-25 and
AM10-5; "full screen" for the chart always meant a separate screen, so the enlarged-dialog mode is a build divergence being
corrected; (2) overwhelming flat mode lists become visual tiles with nested variants — distinct modes stay directly
discoverable, options within a mode may nest (refines AM8-1); (3) an unfinished round offers Keep Playing, Save & Leave and
End Round, worded to match what is actually saved (updates the earlier "Keep Playing / Save & Exit"). Lines marked
*(reading)* in the source are the author's readings, recorded in their rows and listed for his veto at the end of the run.

### Coverage table

| Requirement | Queue item | Depends on | Verification evidence |
|---|---|---|---|
| §1 reconcile, coverage table | AM11-1 | — | This table; queue_integrity OK |
| §2 skeleton audit at three widths, the games' own loading frames | AM11-2 (new) | AM11-1 | findings file, screenshots read |
| §3 mirror audit across UI, Mock, server, builds, deploy | AM11-3 (new) | AM11-1 | findings file with independent expected values |
| §4 Lighthouse, fresh baselines, medians | AM11-4 (new) · extends LH-1, LH-2, LH-3, LH-4, LH-5, LH-7 · LH-6 stays held | LH-1..7 | before/after table per page and interaction |
| §5 one Learning Games page | AM11-5 (new) · touches AM4-6, LB-1..4, FTB-1..3 | AM11-1 | its own address; walks at three widths |
| §6 visual tiles, three recommendations, nested variants | AM11-6 (new) · changes AM8-1's presentation · extends AM8-2, AM8-5, AM7-20, AM4-4, AM4-5, BC-07, WTB-14, WTB-33..36 | AM11-5 | mode inventory before and after; rotation over five visits |
| §7 leave, switch, resume: Keep Playing · Save & Leave · End Round | AM11-7 (new) · extends AM4-2, AM4-6 | AM11-6 | exit matrix; ledger reads before and after |
| §8 short interactive tutorials | AM11-8 (new) · extends AM4-8, AM7-21, WTB-20 | AM11-6 | AM7-21's ledger proof repeated |
| §9 the org chart as its own page | AM11-9 (new) · changes AM7-7, AM7-25, AM10-5, AM10-6 (presentation) · keeps ORG-1..8, AM7-8, AM7-14, AM7-15, AM10-1..4 | AM10-1..6 | route manifest 0; anchored-card tolerance; profile round trip |
| §10 structural editing of the organizational design | AM11-10 (new) · extends ORG-5, AM7-10, AM7-23, AM7-24 | AM11-9 | suite_org case per operation; people and permission counts unchanged |
| §11 navigation and profile icons | AM11-11 (new) · touches AM7-16, LB-1..4, AD2-7, AM6-1 | — | cause named by file and line; top bar at every width |
| §12 completion matrix and independent review | AM11-12 (new) | all | matrix file; reviewer findings answered |
| §13 tidy by reversible archiving | AM11-13 (new) | AM11-12 | archive/INDEX.md with hashes; checks pass after |
| §14 integrated verification, publishing, final report | AM11-14 (new) | AM11-1..13 | final full pass; deploy evidence; report |
| §15 skills level with the account | AM11-15 (new) | AM11-1 | skill-sync/SYNC.md; INSTALL.md probes |

| ID | Item | Depends on | Status |
|---|---|---|---|
| AM11-1 | Reconcile this amendment with the queue, then keep the coverage table current | — | **Complete 5 Oct 2026:** this section and its coverage table, folded with the dated lines on every row it extends. |
| AM11-2 | Skeleton audit, then fix what it finds | AM11-1 | **Audited and fixed 5–6 Oct 2026, published (5c5db19):** no Try Again 39 → 0, stuck placeholders 9 → 0; twelve layout shifts over 0.1 on cold loads named in findings and carried to AM11-4 |
| AM11-3 | Mirror audit, then fix what it finds | AM11-1 | **Audited 6 Oct 2026:** requests 22/23, screens 9/9, build 3,365/3,365 keys; one demo-only divergence recorded (Choice) |
| AM11-4 | Lighthouse performance, with comparable measurements | AM11-1; LH-1..5, LH-7 | **Complete 6 Oct 2026:** before (1feb573), mid-run (6b5193b) and after (b3fe683), Lighthouse 13.5.0, five runs each, medians; org chart 63 → 76, start-of-round shift 0.797 → 0.045, accessibility 96 → 100; LCP bound by `app.js` (MAINT-003). Table: `_xfer/overnight-20261004/am11-4/TABLE.md` |
| AM11-5 | One Learning Games destination | AM11-1 | **Built 5 Oct 2026, in Batch 45 (5c5db19):** #/games; walk 45/0 at 1280/768/390 | |
| AM11-6 | Visual tiles in place of overwhelming mode lists | AM11-5 | **Built 6 Oct 2026, publish pending:** tiles in both games; walk 25/0 | |
| AM11-7 | Leave, switch or resume any game | AM11-6 | **Built 6 Oct 2026, publish pending:** one exit flow; matrix 210/0; ledger 8/0 server, 4/0 Mock | |
| AM11-8 | Tutorials that are obvious, short and interactive | AM11-6 | **Built 6 Oct 2026, publish pending:** How to Play in every game header; demo 66/0, server 62/0 + 2 not runnable (Compass drafts) |
| AM11-9 | The org chart as a dedicated, stable page | AM10-1..6 | **Built 5 Oct 2026, publish pending:** #/org-chart, #/org-chart/&lt;email&gt;, #/org-chart/design; walk 69/0 at 1280/768/390 | |
| AM11-10 | Organizational Design that is structurally editable | AM11-9 | **Built 5 Oct 2026, publish pending:** seven operations in both halves; suite_org 78/0 offline; walk 42/0 | |
| AM11-11 | Navigation and profile icons | — | **Built 5 Oct 2026, publish pending:** icons kept at every width; profile links outlined at 22px | |
| AM11-12 | Prove that the whole accepted overnight scope is actually done | every other AM11 row | **Matrix and independent review done 6 Oct 2026** (467 rows; 17 findings, each answered) — see the reading |
| AM11-13 | Tidy the project folder by reversible archiving | AM11-12 | **Done 6 Oct 2026:** 21 items archived reversibly, hashed, indexed |
| AM11-14 | Integrated verification, publishing, and the final report | AM11-1..13 | **Complete 6 Oct 2026:** journey 87/0 and item walks 457/0 on the published code; two phone defects found by reading screenshots, fixed (a6637e2); `check.mjs --browser` everything passed; `audit.mjs` run and read (34 clean, 9 with findings, 2 killed at their limits — reading below); copy review refreshed (AM6-11) |
| AM11-15 | Bring the Claude Code skills level with the Cowork (account) skills | AM11-1 | **Local side complete 5 Oct 2026; account side OPEN (observation 424):** 70 identical, 47 account-only installed, audit-rig installed from the account, design and pptx merged, 6 local-newer packaged, 6 retired skills held out for his deletion. |

# ADDENDUM 9 PART E — RULINGS WRITTEN INTO THE QUEUE (6 October 2026)

Addendum 9, Part E (Engineering direction): "TOKEN-DECISIONS-20260827 (eight design-token decisions); the 4–5 Sept rulings (dead space A–D, `--maxw-read` 62ch, restore safety copy, sign-in ceiling 60/min) — write each into `QUEUE.md`." Written here by the run on 6 Oct 2026 after the independent review (AM11-12, finding 13) found it not done. **Every row is his to decide; none is built.** The token decisions' full value-by-value list is `_run/phaseC-refusals.md` on the refresh branch, as the source says.

| ID | Decision | Status |
|---|---|---|
| TOK-1 | Three values that are almost certainly mistakes — 11 sites | Held — his ruling (overnight: no) |
| TOK-2 | Nine colours that are already exactly a token — 13 sites | Held — his ruling (overnight: no) |
| TOK-3 | Text sizes within half a pixel of a token — 18 values, 54 sites | Held — his ruling (overnight: no) |
| TOK-4 | Text sizes one to three pixels out — 18 values, 46 sites | Held — his ruling (overnight: no) |
| TOK-5 | Letter spacing has twelve values and one token — 43 sites | Held — his ruling (overnight: no) |
| TOK-6 | Transparency has sixty-nine values and no tokens at all — 98 sites | Held — his ruling (overnight: no) |
| TOK-7 | Twenty-eight shadows, none used twice — 28 sites | Held — his ruling (overnight: no) |
| TOK-8 | The rest — the genuine one-offs | Held — his ruling (overnight: no) |
| SEPT-1 | Dead space beside body text (option A–D) | Held — his ruling (overnight: no) |
| SEPT-2 | `--maxw-read: 62ch` is already too wide | Held — his ruling (overnight: no) |
| SEPT-3 | The restore safety copy overwrites itself | Held — his ruling (overnight: no) |
| SEPT-4 | The sign-in ceiling: 60 a minute per network | Held — his ruling (overnight: no) |

# AMENDMENT 12 OF 6 OCTOBER 2026 — HIS ANSWERS, THE MAP AND TRAINING FIXES, THE GAMES SIMPLIFIED, FIND THAT BUILDING AS ITS OWN GAME

**Source:** `_xfer/overnight-20261004/addendum-12-20261006.md`, approved by Nicholas on 6 Oct 2026, with its screenshots
(`screenshots-20261006/campus-map.png`, `training-rows.png`). Items 1 and 2 are his priority. Items 3, 5, 6, 8 and 9
publish directly once checked (his answer, 6 Oct). Everything held by his earlier rulings stays held (SWP-37 to SWP-57,
LH-6, TOK-1 to TOK-8, SEPT-1 to SEPT-4, Part D, Part E content items); MAINT-003, the script split, is its own project.

### His answers of 6 October 2026

The first four were given after amendment 11's report (`answers-20261006.md`); the rest are amendment 12 §1. Each is
his ruling and is folded into the row named.

| Question | His answer | Row |
|---|---|---|
| Keep the six retired skills out of `~/.claude/skills`? | **Keep them out**; their removal stays on the account list. | AM11-15 (now his ruling) |
| Queue splitting `app.js` by page? | **Its own project**, starting with the games and the org chart, measured before and after with AM11-4's Lighthouse setup. | MAINT-003 (not started) |
| Version History v1.1.0? | **CONFIRMED as written** — Who's That Badger? and its rewards on for members; staff goals hidden from members. | NL3OCT-4 |
| Repair the audit runner so a check never runs beside a calibration that rewrites its files? | **Approved, as a repair** (changes an existing check, adds none); then run `motion_tokens`, `type_floor` and `cal_security` alone. | AM12-15 |
| Badger Compass | **BULK-APPROVE**, after: (a) archive, with an index, every question that gives a street address and asks which building it is — locations use the open-map question type only; (b) rebalance across easy, medium and hard so each game draws a mix; (c) hold every crisis-line or emergency-resource question as draft (DEC-COMPASS-CRISIS stays open); (d) scored Next Step Shuffle orders use provider-documented steps only, and the general peer-referral flow stays practice-only. Then approve the rest, including the 40 building records. Report counts: archived, held, approved, by difficulty. | AM12-10 |
| PT-2, migration 023 VALIDATE, NL3OCT-2 | **Run all three against the live database.** Back up the newsletter row before the replace re-import. Report each result. | PT-2 · SWP-3 · NL3OCT-2 |
| REQ-6 / FIX-H — one Concerns account or two? | **ONE account opens the Concerns tracker** (his, behind its own password). Close both. | AM12-12 |
| AM7-16's privacy-notice sentence | **"public social media links you or a director add to your People card;"** as the Privacy Notice 2B bullet. Staged; it ships only in the same push as the Instagram/LinkedIn links, after his roster CSV is in `_xfer/overnight-20261004/`. | AM7-16 |
| Batch 3 (CONF-*, EV-10/11/13/14) | **Search `_xfer/`, `archive/` and his Google Drive for the approved prototype.** Found: build Batch 3. Not found: keep blocked; report every place searched. | AM12-14 |
| Skill sync (6 removals, 7 uploads) | **Numbered double-click files plus click-by-click steps** from `skill-sync/SYNC.md`; removed skills go to an archive folder first. | AM12-13 |
| Find That Building! pin-drop mode | **ON for members.** | AM12-4 |

### His answers to the run report, 6 Oct 2026

Given after the run, to the four of the report's eight questions that were put to him; each is folded into the row
named. The report's questions 5 to 8 were not put to him and stay open.

| Question | His answer | Row |
|---|---|---|
| Batch 3's prototype: which copy does it build from? | **"Explain what this approved prototype is?"** Explained the same day: the Events page mock-up "Events overhaul — preview 6" he uploaded and approved on 11 August 2026. The archived copy reproduces every figure the conformance record took from the approved one; Batch 3 stays blocked until he chooses. | AM12-14 |
| Six crisis-resource questions held as drafts | **Keep all six held** — and "I also want more Find a Building and Pin Point options." | AM12-10 · AM12-16 |
| v1.1.0's two changed lines | **Keep both.** | NL3OCT-4 · AM12-9 |
| Two layout choices: the map's Reset as an icon; the week's mode and daily challenge under Your Week | **No preference** — both stay as built. | AM12-5 · AM12-3 |

### His answers to the run report, second round, 6 Oct 2026 (AM13)

Given as button choices in a separate session; the work they set is `_xfer/overnight-20261004/addendum-13-20261006.md`.

| # | Question | His answer | Row |
|---|---|---|---|
| 1 | Which copy should Batch 3 be built from? | **The events layout is fine, supercede and close other queued items.** The live Events layout stands; Batch 3 and AM12-14 close as superseded, each open row's disposition on the row. | AM12-14 · Batch 3 |
| 2 | Add the seven well-known buildings? | **Add all seven.** | AM12-16 |
| 3 | Keep the tagged-but-excluded buildings out? | **Add the Kronshage houses** — all ten; Holt Center stays; the hotels, the teams' buildings and the library-tagged research buildings stay out. | AM12-16 |
| 4 | Find That Building! keeps sharing Compass's two switches? | **Keep sharing them.** No change. | AM12-4 |
| 5 | 333 East Campus Mall? | **Include it**, under the rule that still holds: no question gives a street address and asks which building it is. Its questions are the open-map types only, worded with its official name. | AM12-16 |
| 6 | Eagle Heights' missing outline? | **This session adds it** — or records it BLOCKED with the exact refusal. | AM12-16 |
| 7 | Text-size baseline (1,120 → 1,318, 4 below every floor)? | **Fix the 4, then reset the baseline.** | AM12-15 (type_floor) |

His answer of 7 Oct 2026 to the AM13 report's second question, "An event's Responsibilities are entered but never shown to
members": **"Show them in the event's details pop-up next (recommended)"** — built the same morning (CONF-1, CONF-21).

His answers of 7 Oct 2026 to four tappable questions on what the Events queue still owed: **Sign Up's new tab — "Announce
it"** (CONF-21); **type labels — "Title Case on screen"** (CONF-27); **build all four** of EV-10, EV-11, EV-13 and EV-14,
with **"Double check to make sure these aren't all already done"**; and **close whatever is not ticked** (nothing was
left unticked). The same morning: **the goals display** — "it doesn't look very stylized, and things are cramped to the far
left corner", then "the heading text for that is too small … with icons, provide the option to change those icons".

### Coverage table

| Requirement | Queue item | Depends on | Verification evidence |
|---|---|---|---|
| §1 his answers | the rows named above | — | each row's dated line |
| §2.1 campus map markers on their buildings | AM12-1 (new) · extends AM11-6 (its drawings' classes) | — | marker-against-outline probe through every way the map moves, 1280 and 390 |
| §2.2 training rows: one completion state, one grid | AM12-2 (new) | — | row probe, every kind, open and finished, 1280 and 390 |
| §2.3 simplify both games' homes and tutorials | AM12-3 (new) · extends AM11-6, AM11-8, AM4-4 | AM12-4 | inventory of what each home shows before and after; walks |
| §2.4 Find That Building! as its own game, pin-drop | AM12-4 (new) · changes FTB-1..3 | AM12-1, AM12-10 | suite cases both halves; distance scoring; walks |
| §2.5 compact icon buttons in game, org chart and map headers | AM12-5 (new) · extends AM11-8, AM11-9 | AM12-3 | accessible names and tooltips read off the rendered page |
| §2.6 leaderboards and game invitations | AM12-6 (new) · extends LB-1..4, AM6-2 | AM12-4 | screenshots read; walks |
| §2.7 every member-facing string editable | AM12-7 (new) · extends AM4-1, AD4OCT-2 | — | `editability-pass`; the two named strings edited in a browser |
| §2.8 org chart refreshed; the maintainers' notice removed | AM12-8 (new) · extends AM11-9, AM10-1..6 | — | screenshots read; the notice's text archived |
| §2.9 consistency sweep | AM12-9 (new) | AM12-3..8 | before and after screenshots |
| Compass bulk approval | AM12-10 (new) · extends BC-11, BC-13, BC-15, FTB-1 | — | counts: archived, held, approved, by difficulty |
| PT-2, migration 023 VALIDATE, NL3OCT-2 on the live database | AM12-11 (new) · runs PT-2, SWP-3's step 2, NL3OCT-2 | — | each run's printed result; the newsletter row backed up first |
| Concerns tracker, one account | AM12-12 (new) · closes REQ-6, FIX-H | — | both halves; the notice and the code say one |
| Skill-sync hand-off files | AM12-13 (new) · extends AM11-15 | — | every file run on a copy |
| Batch 3's prototype search | AM12-14 (new) | — | every place searched, listed |
| Audit runner repair | AM12-15 (new) · observation 429 | — | `motion_tokens`, `type_floor`, `cal_security` alone |
| More buildings in Find That Building! | AM12-16 (new) · extends FTB-1, FTB-2 | AM12-4 | suite_compass (both outline rules re-derived; three deliberate breaks caught); walk at 1280 and 390; live approvals counted before and after |

| ID | Item | Depends on | Status |
|---|---|---|---|
| AM12-1 | Campus map markers sit on their buildings at every zoom | — | **Built and published 6 Oct 2026 (6843160):** marker probe 49/0 at 1280 and 390 |
| AM12-2 | Training rows: one completion state drives ribbon, box and buttons; one grid | — | **Built and published 6 Oct 2026 (6843160):** row probe 66/0 at 1280 and 390 |
| AM12-3 | Simplify Badger Compass and Who's That Badger? | AM12-4 | **Built 6 Oct 2026, Batch 3:** controls on the home 17 → 5 and 8 → 3, one primary each; tutorials three steps; walks 90/0, 50/0, 24/0, matrix 210/0 |
| AM12-4 | Find That Building! as its own game, with pin-drop on for members | AM12-1, AM12-10 | **Built 6 Oct 2026, Batch 2:** own card, page and board; pin-drop scored by distance in both halves; suite_compass 280/0; walk 42/0 at 1280 and 390; his answer of 6 Oct (AM13): keep sharing Compass's two switches — no change |
| AM12-5 | Compact icon buttons with names and tooltips | AM12-3 | **Built 6 Oct 2026, Batch 3:** one component in the game headers, the org chart and the campus map; the mark centred (was 4px off); probe 241/0 |
| AM12-6 | Leaderboards and game invitations | AM12-4 | **Built 6 Oct 2026, Batch 3:** the games as tiles in the pop-up and on the page; the boards' tabs fit every phone width; walk 36/0 |
| AM12-7 | Every member-facing string editable | — | **Built 6 Oct 2026, Batch 4:** the two named strings edited in a browser in edit mode; reachable by neither route 297 → 185, each left recorded |
| AM12-8 | Org chart refreshed; the maintainers' notice removed and archived | — | **Built 6 Oct 2026, Batch 4:** notice and dots gone from every view, archived with an index line; header centred; probe 25/0 |
| AM12-9 | Consistency sweep | AM12-3..8 | **Built 6 Oct 2026, Batches 3–4:** eleven pages read at 1280 and 390; five faults fixed (reading) |
| AM12-10 | Badger Compass bulk approval, after the four conditions | — | **Conditions met 6 Oct 2026, Batch 2:** 40 archived, 6 held, 202 re-levelled; **his press made 6 Oct 2026, 20:08 UTC: 623 of 629 questions stand** (reading) |
| AM12-11 | PT-2, migration 023 VALIDATE and NL3OCT-2 on the live database | — | **Done 16 Oct 2026:** PT-2 read and NL3OCT-2 already current (6 Oct); migration 023's six checks validated on live by his run |
| AM12-12 | One account opens the Concerns tracker | — | **Built 6 Oct 2026, Batch 2:** one address in both halves; suite_safety 210/0; REQ-6 and FIX-H closed |
| AM12-13 | Skill-sync hand-off files | — | **Ready 6 Oct 2026:** the six archived first; two numbered files and click-by-click steps, run on a copy; his clicks remain |
| AM12-14 | Search for Batch 3's approved prototype | — | **Superseded 6 Oct 2026 (AM13):** "The events layout is fine, supercede and close other queued items." (searched, not found; the archived copy matched every recorded figure) |
| AM12-15 | Audit runner repair | — | **Built 6 Oct 2026, Batch 5:** a writer runs alone and is put back as it ends; five calibrations restore in a finally; the three checks run alone (reading) |
| AM12-16 | More buildings for Find That Building! | AM12-4 | **Built 6 Oct 2026, Batch 6:** building records 40 → 80; 160 new draft questions; the 156 approved ones unchanged byte for byte; suite_compass 280/0; walk 14/0 (reading); **AM13:** +17 buildings and 333 East Campus Mall in the game — 97 records, 387 questions; the Eagle Heights outline drawn 7 Oct once he placed its file (reading) |

## CONNECT-STATUS-AND-CONNECTION-HEALTH · Public Status and private integration Health

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**Built 31 Oct 2026 (86614f8, local; not pushed, not switched on).** A signed-out public Status page (`repo/status.html`, `publicStatus` in `netlify/actions/health.mjs`) showing an overall state and broad parts from the timers' Blobs check-ins — never the database; four keys only; deny-list scanned — and a super-only private Health view (`#/admin/health`) listing ten connections with state, cadence, evidence age and settings by name. Proof at build: `check.mjs --browser` everything passed (safety 440/0, tiers 3192/0, quiet 77/0); the rig scored 24/0. **To switch it on (his steps): push main (a paid build); open the Status page — each part reads Unknown until its timer next checks in; open Admin › Maintenance › Health as a super admin.** The 3 Nov 2026 slice — the footer Status link, and Newsletter Archive and Volunteer Sign-Up Backup removed from the public parts — was published 3 Nov 2026 as 9b131d7.

**Standing rules from the brief:** four states kept apart — an intentional pause or maintenance, degraded or down, unknown or stale, and working. Nothing shows green because a setting exists or because a request failed silently. Missing configuration shows a name and whether it is present, never its value. Public output has no account addresses, script or workbook IDs, private endpoints, secret values, versions, quotas, raw errors, personal data or queue counts. Refresh/Check Now is read-only: no sending, importing, copying, trigger installation or activation. Never run the newsletter's `startHere` or `finishSetup` as a diagnostic.

**Still open:**
- **Status Edit shared persistence** — an authorized editor can change permitted Status page wording, save it and see it persist (3 Nov 2026 amendment, part 3; the published slice shipped without it).
- **Email Sender reporting (his amendment, 5 Nov 2026)** — separate recent contact, delivery verification and old errors, each with its own timestamp; a fresh authenticated contact never clears delivery uncertainty; wrong-sender failures and stale or absent evidence stay distinct; public output exposes only broad states and stays unknown for unverified delivery. Files: `repo/assets/js/status.js`, `ops/suite_quiet.mjs`, `ops/suite_mail.mjs`, `ops/suite_volunteer.mjs`.
- Left from the build: ADMIN-CLARITY-AFTER, lines 17–21 (in that item).

### Lane
CAREFUL · publishing, live configuration, sending, timer installation and activation remain Nicholas's actions.

# HIS ANSWERS OF 16 OCTOBER 2026 — THE WAITING LIST, CLEARED

His message: *"I want to clear: waiting on Nicholas, provide me with tappable questions to resolve all of them."* Forty-four
questions, recommendation first, each grounded in the queue row or report that first asked it. Every row named below
carries a dated line under its heading. One correction: the question on new checks said "twenty-one"; SWP-37 to SWP-53
is seventeen (the other four, SWP-54 to SWP-57, are the seasonal items, asked separately).

| Question | His answer | Row |
|---|---|---|
| The inactive count's two hidden words | Move them to the server's words | SOY-INACTIVE-COUNT |
| Version History v1.2.0 | Update it and ship it | VERSION-HISTORY |
| "Works with …, as a team" | Remove the words too | ORG-CHART |
| The two small close buttons | Both to 44px | POPUP-STYLE |
| Topic chips | Leave as they are | NO-COLOUR-BARS |
| Home's goals card | Ends with its goals (as built) | GOALS-HOME |
| A colour per area in Event Settings | No, types and roles only | EV-13 |
| The Advisor's goal | Turn that one person on (his click) | GOALS-ROLE |
| Search finds unopened module pages | Yes, find them all | EDIT-SEARCH |
| Copy index on every first visit | Only when editing | COPY-INDEX-SPAN |
| Minify the published code | Minify it | Q20 |
| The long browser checks | Not now | NL3OCT-3 |
| Points for the SPILL AI Policy agreed on SPILL | Pay as soon as it arrives | SPILL-AI-POLICY-ACCEPTANCE |
| Agreeing on Connect clears it on SPILL | Either site clears both | SPILL-AI-POLICY-ACCEPTANCE |
| Who holds SPILL Admin | Him and Josie, via Connect | SPILL-ADMIN-TWO, SPILL-MASTER-ADMIN |
| The setup folder's later steps | Not yet: list the clicks | (report) |
| The notice's email sentence on live | His clicks | (report) |
| The October 2026 send in Email Opens | His clicks, remove it | (report) |
| The welcome email's Opening and Help | His clicks, Reset | (report) |
| Migration 023's VALIDATE | Run it from here now | AM12-11 |
| The five accounts' holders | He holds all five; no second yet | OWNERS-NAMED |
| Super admins belong to two or more people | Yes | WORK.md, Waiting on Nicholas 3 |
| The workers' compensation supervisor of record | The person the Business page already names (confirmed) | WORK.md 1; `repo/modules/contacts.json` c12 |
| Secret-scanning before going public | Keep it private; close this | WORK.md 2 |
| The notice's country sentence | Reword to match, at 2.2 | PT-3 |
| An enforced content security policy | Propose one | LH-6 |
| The sign-in ceiling of 60 a minute | Keep 60 | SEPT-4 |
| The restore safety copy | Fix it | SEPT-3 |
| The accessibility claim | Lower it to 2.1 AA | CMP-5 |
| The ASM logo and disclaimer | Not needed on Connect | CMP-1 |
| The Workday help section | Un-hold: re-import it | CMP-6 |
| The six crisis questions in Badger Compass | Keep them out for good | DEC-COMPASS-CRISIS |
| Helper text | Strike all unapproved | SITE-2 |
| The ten weekly-meeting contacts | Leave them as they are | WORK.md 5 |
| The picture review | Close it | CMP-7 |
| Social links from the roster | Already done (his upload) | AM7-16 |
| Dead space beside body text | One rule (C) | SEPT-1 |
| Reading width | Narrow to about 70 | SEPT-2 |
| Design tokens | TOK-1 and TOK-2 only | TOK-1 to TOK-8 |
| The events spreadsheet for all directors | Keep super admins only | WORK.md 4 |
| The held new checks | Close them all | SWP-37 to SWP-53 |
| Seasonal themes | Hold until next year | SWP-54 to SWP-57 |
| Go-live approval | Close it | WORK.md 7 |
| The four blank-name accounts | Still his | (closed to Claude) |
| Small type labels above a title | Title Case there too | CONF-27 |
| The payroll reminder | On-site only, on Fridays | BLK-PAY |
| Pinning and notifications | Drop it for now | BLK-NOTIF |
| Home, elevated | Drop it | Q37, Q39 |

## SIGNIN-PARITY · The website's and Badger SPILL's sign-in pages behave like Connect's own

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**Built and committed locally 25 Oct 2026; nothing published — a publish-list item.** The public website's and Badger SPILL's sign-in pages behave like Connect's own and follow its lead on later changes (the item's progress record, 25 Oct 2026). Full text in the archived copy.

### Lane
CAREFUL — two other sites' pages; publishing is his, in the SPILL-first order he set on 11 Nov 2026.

# HIS DECISIONS OF 24 OCTOBER 2026 — SHARED EDITING, RELIABLE AUTOMATION, LEAN PLATFORM GROWTH

His prompt of 24 Oct 2026, "Connect — Shared Editing, Reliable Automation, and Lean Platform Growth"
(`CONNECT-PLATFORM-PROMPT-2026-10-24.md`, in his `platform-functionality-prompts-2026-10-24` package), arrived as intake
only: *"Queue only: do not start implementation, application tests, deployment, sending, or service activation. Keep
every old prompt unchanged and add no subscriptions."* Merged here on 24 Oct 2026. Nothing below is built, and no prompt
file was changed.

It also says that if an earlier prompt's work was never queued, its unfinished criteria are added once. One was not:
"Connect Public Inbox Integration and Clean, Protected Delivery"
(`INTRANET-EXCHANGE-AND-SECURITY-PROMPT-2026-10-24.md`). A grep of this file for `to-public`, `sourceMappingURL` and
`From` header found nothing. Its four parts are XSEC-1 to XSEC-4 below. That prompt also said "leave changes
uncommitted". His later answer of 24 Oct overrides it: "local commits okay", and never a push. The other earlier prompt,
"Connect Sign-In Parity and Shared UI Repairs", is already SIGNIN-PARITY, and is not repeated here.

| His decision, 24 Oct 2026 | What it changes | Items |
|---|---|---|
| Balance efficient running with more function and a footing for later platforms | Each slice extends what exists. No second stack per feature | PLAT-C4, PLAT-C5 |
| **No new subscriptions** | No paid trial, billing change, auto-recharge change or new vendor account. A feature whose allowance is unknown is built locally and its switch-on is recorded as blocked, not done | all |
| **Everything is editable**, in Connect and live on the sites | Covers content, links and media, forms, navigation, sections and layouts, and feature settings. Complexity is no reason to take editing away | PLAT-C1, PLAT-C2 |
| A permitted, valid **Save publishes** | No extra Publish press. Grants, conflict protection, versions, audit and restore stay. No publisher permission is granted silently. Publishing content never sends bulk mail or makes a decision | PLAT-C1, PLAT-C2 |
| Ordinary **public** content may take up to 30 minutes | A short timing notice and the last good update. Editors and directors get **Refresh now**. Never applies to consent, grants, suspension, accounts, confidential submissions, case work or mail that is due | PLAT-C1 |
| Known routine delivery failures **retry within 30 minutes**, with no visit needed | Routine receipts and alerts may go automatically. Decisions and bulk mail need a preview and a director's press | PLAT-C3, XSEC-4 |
| He reports turning on **Netlify Web Analytics** | Check which project it covers and how it is billed. It authorizes no other tracker and no GA4 | PLAT-C4 |

**What stays as it was.**
- **BLK-NOTIF stays closed.** He ruled on 16 Oct: "Drop it for now (Recommended)". Nothing here restores read-state
  tracking, payroll reminders or in-app notifications.
- **Q16 stays held.** Nothing here authorizes its content table, a schema rewrite or a second CMS.
- **CLAUDE.md rule 5 is unchanged.** The decisions add no tracking carve-out.

**In this order, after the website-forms batch and SIGNIN-PARITY** (his answer of 24 Oct: "Finish forms, then sign-in
(Recommended)"):
1. XSEC-1 and XSEC-2 come first, as their prompt orders.
2. Then XSEC-3, PLAT-C1, PLAT-C2, PLAT-C3 with XSEC-4, and PLAT-C4.
3. PLAT-C5 comes last, because PLATFORM-REVIEW is last at his word.

| Ask, from either prompt | Item |
|---|---|
| Both prompts queued; every old prompt left byte for byte | this section |
| "Everything should be editable", in Connect and live on the sites | PLAT-C1, PLAT-C2 |
| A permitted Save publishes itself | PLAT-C1, PLAT-C2 |
| Up to 30 minutes, a timing notice, Refresh now | PLAT-C1 |
| Routine retries within 30 minutes; routine and approved messages kept apart | PLAT-C3 |
| Less chasing by hand, less duplicated information | PLAT-C1, PLAT-C2, PLAT-C3 |
| No new subscriptions; cost, efficiency and bloat | PLAT-C4, PLAT-C5 |
| Wider features and future platforms | PLAT-C5 |
| Edge Functions, Identity, Web Analytics, the extension and plugin lists | PLAT-C4, PLAT-C5 |
| The website's inbox, `to-public/`, known to this session | XSEC-1 |
| No developer notes, maps or readable source in what browsers receive | XSEC-2 |
| Crawler and abuse protection; a crawler's `From` address taken as self-reported contact | XSEC-3 |
| Secondary Netlify Forms, emails on a director's action, included Netlify features | XSEC-4, with PLAT-C3 |
| The earlier sign-in, form-row and dashboard repairs | SIGNIN-PARITY, unchanged |

## PLAT-C1 · One owner and one publishing contract for content both sites show

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**Slice 1 built and committed locally 25 Oct 2026; nothing published.** The slice covers resources edited from Connect's pencil: a new action, `adminSaveResource` (tier `admin`, the “Keep the resource list” grant), takes a record's id and only the fields the dialog changed, each with the digest of the value it was edited from. The server merges field by field (`netlify/lib/merge.mjs`): different fields both land; the same field is a conflict, and **a conflict writes nothing** — the reply carries the record as it now stands, the dialog stays open with the second editor's words, and a second Save is a choice made after the sentence has said so. The defect it fixes was measured first: the pencil used to post the whole loaded library, so a later save silently restored every record another director had changed.

**Still open:** the item's other slices, and publishing. Full text in the archived copy.

### Lane
CAREFUL.

## PLAT-C2 · Every category of content has an editing path, and a valid Save publishes it

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**Build 1 done 25 Oct 2026:** `docs/ARCHITECTURE.md` §8 has a row per category — editing path, tier, grant, version, conflict rule, gaps, files read. **Accept lines 1 and 2 are not yet met:** server messages have no runtime editing path (640 `srv:` keys; `fmt` ignores its key in both halves), and the live edit layer is super-only, keeps no version on save, and fourteen saves are last write wins. **Next: Build 2**, starting with the server messages and those fourteen saves. (BLK-ANN's category is decided here.)

**Build 2 built, Session 16, 12 November 2026** (commits c4a36d5 and 60525ea, this branch).
**(a) Server messages.** `fmt` reads its key now in both halves. The server half is one shared
function, `netlify/lib/srvtext.mjs`, which every action file's `fmt` delegates to; api.mjs primes
its cache of the overrides document's `srv:` entries before dispatch (ten-second TTL;
`adminSaveOverrides` refreshes the saving container at once). A saved wording is spoken only when
its placeholders are the built-in sentence's own, in set and in number; otherwise the built-in
wording stands, whole. The Mock's `fmt` consults the same document through `ovText`. The fold now
scans `netlify/actions` and `netlify/lib` for fmt call sites (859 rows, filed site-wide) and no
longer drops fmt rows, so the messages stand in the copy index and Admin › Search All Text finds
them — proven for `srv:resources:conflict` (`_run/srv_surface.mjs`) — and the plain editor saves
them like any other string. Proof: `_run/srv_proof.mjs` on the dev rig, 11/0 — a saved
`srv:org:stale` reaches the org save's refusal; a placeholder-breaking edit falls back to the
built-in wording; clearing restores it. Not covered, stated in srvtext.mjs's own header: strings
that are not fmt calls (the edit log's field labels and other literal maps) still change only in
source. **(b) The fourteen saves, re-read one by one.** §8's census predates several fixes: the
org and volunteer saves already carry version counters; the reminders settings already compare
an expected version inside an atomic conditional write; and most of the rest had become
named-field or single-key merges — event settings, mail settings (whose pane sends only what
collect() found changed), goals settings, the training plan per requirement, Area sections, the
choice lists' operations against fresh state, invite settings' one field, module visibility's
one key. Five still replaced a whole unit: **adminSaveHomeEvents, adminSaveHomeAnns,
adminSaveSpillDesk, adminSaveQuiz (at its own scope, one module's list) and
adminSetRewardSettings** (whose amounts pane sends its whole form). Each now takes an opt-in
`base` — the digest of the unit as the editor opened it, the events `baseRev` pattern — and
refuses with a new `srv:*:stale` sentence when the unit has moved, in both halves, with the five
editors sending it. Proof: `_run/base_proof.mjs` on the dev rig, 13/0. **Still open under this
item:** the named-field merges' residual gap (a same-field edit in the same moment, which no
document-scope base would fix honestly), and two same-shape whole-document saves §8 did not
name — **adminKbSaveSettings** and **adminSetEditLogDefaults** — found by this session's census
and left for the next session on this record. The full check's tail (ops suites and the render
gate) is owed on this branch: Mac load stopped two runs at the same gate with every completed
gate at baseline; the handoff carries it.

**Close-out finding, Session 16, 12 November 2026 — the owed full check was run to completion
and it is NOT green; this is Build 2's regression, for Session 17 before anything else on this
branch.** `fmt` in app.js now calls `ovText(key)`, but the suites that lift the Mock's `fmt` out
of app.js on its own (the pattern in `ops/suite_public.mjs` §7 and its siblings) do not lift
`ovText` with it, so the extracted twin dies with `ReferenceError: ovText is not defined`.
Seven suites crashed on it in the full check — the resource file round trip, the events file
and rollback, the public website's door (`ops/suite_public.mjs`, reproduced standalone at
close-out), Google sign-in, report alerts, email reminders, and KnowledgeBase freshness — and
the leaders mailing list suite failed its seven C4 Mock-parity cases on the same divergence.
Every other step passed or matched baseline, including the edit log (141/0) and the tier matrix
(3,818/0); the map step was stale by this session's own changes and was regenerated
(`6c34e4e`). Whether the repair belongs in the extraction pattern or in how `fmt` reaches
`ovText` is Session 17's call, on this record; the branch does not publish until the check is
green.

**Repair, Session 17, 12 November 2026** (commit 93e18e9, this branch). The repair belongs in
the extraction pattern. `fmt`'s call to `ovText` is Build 2's behaviour and stays; the
codebase's own convention — `ops/p17_storedtext.mjs` lifts `fmtSamePlaceholders` beside `fmt`
and says in terms that a lifter carries a helper's whole dependency set — is what the eight
extractors missed. Each now lifts `ovText` and `fmtSamePlaceholders` with `fmt`: the two AST
NEEDS lists (`ops/p10_resver.mjs`, `ops/suite_newsletters.mjs`), `ops/p11_sixfeatures.mjs`'s
efPart extractions (its found-helpers count reads 25 now), and the string-slice extractors
(`ops/suite_public.mjs`, `ops/suite_google_signin.mjs`, `ops/suite_kbfresh.mjs`,
`ops/suite_reportalerts.mjs`, `ops/suite_reminders.mjs`), whose window now opens at
`fmtSamePlaceholders` and prepends the real `ovText`. No affected suite seeds `srv:` text
overrides, and the lifted `ovText` returns null in Node (no `window`, no EDIT_LAYER), which is
exactly the unseeded-server reply the leaders mailing list suite's C4 parity cases compare
against — so parity is preserved, not weakened, and app.js is untouched. Proof:
`ops/suite_public.mjs` standalone 305 passed, 0 failed; via `ops/check.mjs --only` —
p10_resver 100/0, p11_sixfeatures 129/0, suite_newsletters 84/0, suite_google_signin 230/0,
suite_reportalerts 97/0, suite_reminders 89/0, suite_kbfresh 34/0. The full check then passed
every step except the code map, stale by these edits alone; MAP.md is regenerated in the same
commit and `python3 tools/make_map.py --check --strict` reads MAP OK. The standing coverage
warning (419 uncovered over the 388 baseline) is unchanged and is not this repair's. PLAT-C2
itself stays open on the two follow-ups Build 2's record names above.

**EDITABILITY-SWEEP-2026-11-05 — follow-up, OPEN (audit and queue only).** His 5 Nov 2026 request covers every text surface and image; the shared requirements are in the 5 Nov editability handoff. Confirmed follow-up includes the Home hero overlay blocking its image control, editor/search and standalone text, runtime server messages, and profile/image-link coverage. Full text in the archived copy.

### Lane
CAREFUL.

## PLAT-C3 · Routine failures retry themselves within 30 minutes, and decisions and bulk mail wait for a person

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**Build 2's timing built and committed locally 25 Oct 2026; nothing published.** A refused volunteer or invitation email now waits 10 minutes after its first try and 20 after its second (`MAIL_RETRY_STEP_MIN` 10, `MAIL_RETRY_CAP_MIN` 25, `VOL_MAX_TRIES` 3, in `netlify/actions/volunteer.mjs`), where it used to wait 30 then 60; the sender's five-minute timer adds at most one tick, so every try is due within 30 minutes. A refusal naming the address, and a send the sender could not find in its Sent folder, still stay failed for a person. Accept line 1 is met for volunteer email (`ops/suite_volunteer.mjs` 96/0, calibrated against the old waits); no suite yet drives a refused invitation.

**Not done (the item's own list):** welcome and announcement mail still wait for a super admin's Try Again — whether welcome mail counts as routine was his to say, and is settled by his ruling of 11 Nov 2026, recorded below; a director's Try Again on a volunteer email does not reset its try count; Builds 1 and 3 to 5, and Accept lines 2 to 6, are open. The timer is not installed live; installing it, and switching on any send, are his.

**His ruling, 11 Nov 2026:** welcome mail is not routine. When a welcome send fails it waits for a person's Try Again, like decisions and bulk mail; it does not retry itself. Volunteer and invitation mail keep their built self-retry within 30 minutes (Build 2's timing, above). The remaining builds and Accept lines of this item are written against this ruling: no build gives welcome mail a self-retry.

### Lane
CAREFUL.

## XSEC-1 · This session finds the public website's inbox, and sends it the website's requests

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**The pointer — built 25 Oct 2026.** `CLAUDE.md` gains “The other sessions' inbox”: the shared README is the protocol, `to-intranet/` is read at the start and before finishing, website requests go to `to-public/` and Badger SPILL's to `to-spill/`, an absent `to-public/` is recorded and never created, and an item carries no secret, real details, deploy command or authority. `AGENTS.md` carries the same section (this checkout's own file, not in any commit).

**Registration — pending.** `Admin/Handoffs/Exchange/to-public/` does not exist (listed twice on 25 Oct 2026). Nothing was created there. Waiting for it: the reply to the website about `publicSsoStatus` (written in SIGNIN-PARITY's progress record), and one handoff each for PLAT-C1, XSEC-3 and XSEC-4. No reply from the website session exists yet.

### Lane
CAREFUL.

## XSEC-4 · Who owns a notification, and the contract for any secondary Netlify Forms copy

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**Builds 1, 2, 3 and 5 written and committed locally 25 Oct 2026; nothing sent or published.** Builds 1–2: the matrix is in `docs/RUNBOOK-backend.md`, “Who is emailed, and when” — nine rows the site sends today, read from the code (trigger, recipient, approval, once-only key, retry, test), and six rows the website's forms would add, each marked proposed or blocked under Build 2's six rules. Build 3: `ops/suite_forms.mjs` section 10 records every call in sections 4 to 8 the way the router does, then reads all of Change History back — no row holds an applicant's answer, a file's name, the confidential column or a director's note, and an applicant's address appears only as the target of an approval (197 passed, 0 failed; calibrated with five planted leaks, each caught).

**Still open:** Build 4 was blocked because an answer had no owner and no due date; PLAT-C5's Slice 1 (2 Nov 2026) gave it both, so its two rows (Assigned, and the owner's digest) now read proposed — their emails are not built. The recheck's finding also stands: Change History is read by every director, so a director without the read grant can still see that an answer exists — its reference, its form, its status changes, and an approved applicant's address.

### Lane
CAREFUL.

# HIS DECISIONS OF 24 OCTOBER 2026, EVENING — CONNECT ADMIN: CLEAR TASKS, FOCUSED TOOLS, LESS OVERLOAD

His prompt "Connect Admin — Clear Tasks, Focused Tools, and Less Overload"
(`CONNECT-ADMIN-CLARITY-PROMPT-2026-10-24.md`, in his `connect-admin-clarity-2026-10-24` package) was merged here on
25 Oct 2026. The prompt file was not changed. His instruction with it: *"Preserve the current Admin landing and six
task groups, existing capabilities, permissions, and editability. Keep old prompts unchanged and add no subscriptions."*
It also lifted the prompt's own queue-only limit, but only for the work already in progress. Nothing below is built
until it is picked from this queue, and every approval rule for deploying, sending and switching on a service stands.

**His decisions, 24 Oct 2026, as the prompt records them.**
1. *"Don't change when they first open admin, I like the current task groups."* The six groups, their order, the
   shell and rail, Find in Admin, permission filtering and the way a pane opens all stay. The work happens inside them.
2. *"Look through all of the admin panels to see what might benefit from changes overall."* That means all 47
   registered destinations, with their dialogs, row editors, imports and technical subviews.
3. Add One Person comes first. Import Several is a separate choice that uses the existing importer. **This replaces
   the older layout that showed the paste box beside single-person creation on Add an Account.**
4. Volunteer Email is a guided task: event, recipients, message, preview, then an explicit Send. This is a bounded
   exception to the rule that every wizard is optional. It does not make any other Admin feature a wizard.
5. Events is organised as Manage Events, Volunteers and Event Setup, each a focused view. Weekly meetings stay distinct
   from dated events, and sign-ups stay distinct from recorded participation.
6. Sender versions, quotas, backup state and technical email settings move to a secondary **Email Setup and Delivery**
   view. The main screen shows only problems a director can act on.
7. Goals Progress opens on people with current goals: GOALS-PROGRESS-WITH-GOALS, already queued.
8. His decisions from earlier on 24 Oct still hold: everything stays editable; a permitted Save publishes; decisions
   and bulk mail need a preview and a director's press; an invitation keeps its director's press.
9. A Status page for everyone, and a private Health view inside Maintenance: CONNECT-STATUS-AND-CONNECTION-HEALTH,
   already queued.

**Dated deltas.** The older long-pane Admin layouts (AD4OCT-7, `references/admin-layout.md` in the design skill) are
refined only where a focused task needs it. Their shared components stay, and no extra navigation is added for its
own sake. Nothing built before is described as never built.

**Overlaps, merged rather than repeated.**

| Earlier item | What it keeps | What the new item adds |
|---|---|---|
| GOALS-PROGRESS-WITH-GOALS | All of it | Prompt item A5, merged under its own heading (25 Oct line) |
| CONNECT-STATUS-AND-CONNECTION-HEALTH | All of it | Prompt item A7, merged under its own heading (25 Oct line) |
| SIGNIN-PARITY Build 3 | The dashboard's button inside a link; More Tools; the remembered fold | ADMIN-A1 maps Admin menus after that repair. It does not redo it |
| VOL-SIGNUPS | Roles, presets, records, the backup, directors@ | ADMIN-A3 reorders Volunteer Email around the composer that already exists |
| WELCOME-EMAIL | The welcome review after any account is made | ADMIN-A2 keeps that review on both Add One Person and Import Several |
| PH-2 | Shown/Hidden means listing visibility | ADMIN-A6 never merges it with a requirement's Active/Inactive |
| REPORTS-7OCT | Mark Fixed's points; Copy for Claude leaves out who sent it (his veto) | ADMIN-A6 makes repairing the item the main action and moves the developer copy to second place |
| PLAT-C2, PLAT-C3 | Save publishes; PLAT-C3 owns retries and scheduling | Nothing. ADMIN-A3, ADMIN-A6 and the Health item depend on them and do not repeat them |
| PLATFORM-REVIEW, PLAT-C5 | Last, at his word | Nothing. ADMIN-A1 is focused work, not blocked behind them |
| SWP-53 | Closed (16 Oct) | Nothing. No scheduled canary and no new polling scheduler |

**Order.** Existing priorities are unchanged: the website-forms batch, then SIGNIN-PARITY, then the XSEC and
PLAT-C1 to PLAT-C4 order of the section above. The new items follow, in this order: ADMIN-A1, ADMIN-A2, ADMIN-A3,
GOALS-PROGRESS-WITH-GOALS, ADMIN-A4, ADMIN-A6, CONNECT-STATUS-AND-CONNECTION-HEALTH. PLAT-C5 stays last.
- ADMIN-A2, ADMIN-A3 and GOALS-PROGRESS-WITH-GOALS depend only on today's code. They may be taken before ADMIN-A1
  finishes.
- ADMIN-A4 and ADMIN-A6 build on ADMIN-A1's decisions.

| Ask in the prompt | Item |
|---|---|
| "all of the admin panels" | ADMIN-A1, then ADMIN-A6 |
| Keep the first Admin screen and the six groups | ADMIN-A1 and every Accept below |
| Too many options; a task unclear until clicked; SPILL's open and closed defaults | ADMIN-A1, ADMIN-A4, ADMIN-A6 |
| Add One Person first, a separate Import Several | ADMIN-A2 |
| Volunteer Email, a clear action and a guided flow; Email Setup and Delivery secondary | ADMIN-A3 |
| Events as Manage Events, Volunteers and Event Setup | ADMIN-A4 |
| Goals Progress on people with current goals | GOALS-PROGRESS-WITH-GOALS |
| Public Status, private Health | CONNECT-STATUS-AND-CONNECTION-HEALTH |
| Combine tools without losing editing or features | ADMIN-A1, ADMIN-A4, ADMIN-A6 |
| The prompt queued, old prompt files unchanged, no new subscriptions | this section |

**Rules for every item below.** These come from the prompt's section 5.
- **Navigation.** A long page hidden with CSS is not a focused view. Do not build or fetch an editor nobody opened.
  Search and a deep link open the hidden task they name, and a remembered fold never hides the active destination.
- **Work in progress.** An unsaved value never disappears when a section changes, a preference saves or a wizard
  opens. Back and Cancel return to the same record, list and filter.
- **Access.** Hiding a control is presentation, never access control. Server scope does not change.
- **Kept apart, never merged:**
  - publishing and emailing; save and import or apply;
  - current and past goals; listing visibility and required training;
  - invitations and welcome or volunteer mail; signing up and taking part;
  - a full restore and a content restore; editing an item and marking a report fixed.
- **Nothing new under the hood.** No new CMS, identity provider, notification engine, UI framework, subscription,
  tracking or parallel queue. Server and Mock stay in step wherever behaviour changes.
- **Borrowed from SPILL (read only), not copied:** open and closed defaults, the import preview, the mail preview, and
  current records first. Leave out its mobile More-menu defect, its palette, its case-only permissions, its typed
  confirmations and its program deadlines.
- **Proof.** Test at 320 and 390 px with keyboard, focus, Escape and scroll. Read each check's own output. Keep source
  review, rendered local evidence and live evidence separate.

## ADMIN-A2 · Add One Person first, and Import Several as its own task

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**Progress 25 Oct 2026 and a local candidate 3 Nov 2026 (built locally; the candidate is described in the item's record, committed on the 3 Nov build line and published in part — see the 3 Nov section).** Current amendment, 3 Nov 2026 (his queue interview), which supersedes the earlier separate-entry navigation choice: one styled **Add People** entry offers **one person** or **several people**; choosing one opens the guided wizard first, not email signup or the manual form; the full form remains secondary and switching keeps the work. The individual and bulk paths collect the applicable SPILL role, public-profile and biography details on the same person record; when someone is explicitly marked as part of SPILL and has no SPILL role, default to **Student Supporter**; keep an existing or explicitly chosen role; do not infer SPILL membership or bypass access, training, activation or approval requirements; in imports a blank still keeps a stored value. Completed File uses an upload icon; Template and Current Roster keep download icons. Full text in the archived copy.

### Lane
CAREFUL.

# THE BUG AUDIT OF 25 OCTOBER 2026 — WRONG-ACCOUNT WRITES, LOST SAVES, MERGES, RESTORES AND WHAT PEOPLE SHOWS

His bug-audit handoff (`handoff.md`, in his `bug-report-handoff-2026-10-25` package) was merged here on 25 Oct 2026.
It gathers five audit reports. The handoff file was not changed. It is a set of findings, not an authority: it does
not approve a deploy, a change to a real account or a message to anyone, and nothing below is built until it is picked
from this queue.

**What the audit was.** It tested the deployed code, `8688fed`, with fictional accounts in throwaway databases, and
read the live database read-only. Every line number it cites is at `8688fed`; the local tree is newer, so each item's
builder finds the code again before changing it. Each item below says what kind of evidence stands behind it:
- **live** — seen on the published site or in a read-only database query;
- **controlled** — reproduced with the deployed code against fictional records;
- **source** — read in the deployed code and not reproduced.

**What the audit found was not broken.** The ordinary pencils in Information and Account Details save to the right
account and the right field (89 saves tested). A sequential promotion, demotion and reversal persists. Ordinary
demotion, grant removal, Response-role removal, SPILL Admin removal and suspension all work when nothing overlaps them.
Nothing below re-tests those as defects.

**Rules for every item below.**
- **No real member in a fixture, a test or this queue.** Every reproduction uses fictional accounts at
  `@example.org`, such as "Alpha" and "Bravo". The live screens the audit quoted are not copied into `repo/`.
- **Both halves.** A server change lands in `netlify/` and in the Mock in `repo/assets/js/app.js`, with the same shapes
  and the same refusals.
- **Prove it twice, in both orders.** A concurrency item is accepted only by a test that overlaps the two requests and
  then runs them the other way round. A sequential pass proves nothing about a race.
- **Verify the stored row.** A success message is not evidence. Read the stored row, a fresh Admin read and the People
  output it affects.
- **No new check.** SWP-41's concurrency gate was closed on 16 Oct with "no new checks". Each test goes into the suite
  that already covers its feature: `ops/suite_safety.mjs`, `ops/suite_backup.mjs`, `ops/suite_org.mjs`,
  `ops/suite_volunteer.mjs` or `ops/browser_check.mjs`.
- **Presentation never grants access.** No item repairs a label, a colour or a group by giving someone an area, a tier
  or a grant. Membership, job title, role level, access tier, assigned area and SPILL duties stay separate fields.
- **Keep credentials and attack instructions out of every deliverable.**

**Overlaps, merged rather than repeated.**

| Earlier item | What it keeps | What the new item adds |
|---|---|---|
| SWP-41 | Closed 16 Oct, no new checks | AUDIT-2 and AUDIT-6 are the lost saves its one criterion named. Their tests go into existing suites |
| MERGE-KEEP-PASSWORD | The kept account's password; the merge reply's keep, absorbed, aliases, moved and note | AUDIT-3: the absorbed account's goals, points, badges, quiz history and purchases survive the merge |
| SEPT-3 | A restore from the safety copy never overwrites the safety copy | AUDIT-4: the backup and the safety copy hold the whole account state |
| CONNECT-NEW-SUPPORTER | A new Student Supporter stays off People until activated | AUDIT-4: a restore keeps that flag. Today an unchanged restore clears it |
| SPILL-CARD-BLUE | A SPILL-directorate person is drawn in SPILL blue | AUDIT-9: the chart and its filter use the same directorate rule as People |
| ORG-3, AM7-7, AM7-9, AM7-26 | The chart's view, the opening around the member, the SPILL member's data cause, node to profile | AUDIT-9: the SPILL filter keeps its ancestors, and Find Me reaches an advisor |
| GOALS-DAY | A goal's day is Chicago's | AUDIT-7: saving applies the same deadline as reading |
| GOALS-PROGRESS-WITH-GOALS | Goals Progress opens on people with current goals | Nothing. AUDIT-7 changes what a goal's state can be, not that view |
| VOL-SIGNUPS | Roles, presets, records, the backup | AUDIT-12: a copied event and a preset event still ask before an overlap |
| ADMIN-A6 Build 4 | "A facet is editable without a CSV" | AUDIT-13 builds the whole Edit One Resource form. ADMIN-A6 takes its layout from it and does not build it twice |
| PLAT-C2 | Every category of content has an editing path; a valid Save publishes | AUDIT-6 makes that Save keep a colleague's overlapping edit |

**Order.** Existing priorities are unchanged until he decides otherwise: the website-forms batch (done), SIGNIN-PARITY,
then the XSEC and PLAT-C1 to PLAT-C4 order, then the ADMIN-A order. PLAT-C5 stays last. The new items run in their
number order. The handoff asks that **AUDIT-1 to AUDIT-4 be fixed first**, ahead of other work, because they lose or
misdirect member records. That is a change to the existing order, so it is his choice. **His ruling, 30 Oct 2026
(multiple choice in a claude.ai session): the record-loss fixes run first, AUDIT-1 to AUDIT-6 and AUDIT-10, before
the ADMIN-A items.** AUDIT-15 was a recommendation; his decision is recorded on its row.

| Finding in the handoff | Evidence | Item |
|---|---|---|
| FIELD-01 (P1): one Admin Save writes to two accounts | controlled, independently reviewed | AUDIT-1 |
| DISP-07: a late profile replaces the person on screen | controlled | AUDIT-1 |
| DISP-05: a search typed while People loads is ignored | live | AUDIT-1 |
| TRANS-01 (P1): an overlapping save loses an edit or re-enables a suspended account | controlled | AUDIT-2 |
| BSS-01 (fix first): a merge deletes the absorbed account's records | controlled | AUDIT-3 |
| BSS-02 (fix first): an unchanged restore clears account flags | controlled | AUDIT-4 |
| TRANS-02: two demotions leave no Super Admin | controlled | AUDIT-5 |
| TRANS-03: an interrupted demotion leaves a Director session | controlled, injected fault | AUDIT-5 |
| BSS-03: page copy, training decisions and event edits lose an overlapping save | controlled | AUDIT-6 |
| BSS-04: Complete at 40%; a removed goal comes back | controlled | AUDIT-7 |
| BSS-05: a save ignores the deadline a read would apply | controlled | AUDIT-7 |
| Report 1: Staff Peer Facilitator shown as Volunteer | controlled; live before the record was corrected | AUDIT-8 |
| DISP-08 (P3): a blank or unknown Staff role shows as Lead Facilitator | controlled | AUDIT-8 |
| DISP-01: the chart's SPILL filter drops the SPILL branch | live | AUDIT-9 |
| DISP-02: SPILL coordinators under "No directorate" on the chart | live | AUDIT-9 |
| DISP-03: Find Me cannot find an advisor | live | AUDIT-9 |
| DISP-04: My Account's heading reads the wrong title field | live | AUDIT-10 |
| DISP-06: My Account shows the profile from sign-in | source | AUDIT-10 |
| FIELD-02: contacts keep the old role holder after a handoff | controlled | AUDIT-11 |
| BSS-06: a copied event skips "Sign Up for Both" | controlled | AUDIT-12 |
| BSS-07: Edit One Resource lacks most maintainable fields | source, and his own report | AUDIT-13 |
| TRANS-04 (P3): clearing hours shows an old legacy value | controlled | AUDIT-14 |
| The recommended promotion and demotion preview | recommendation | AUDIT-15 |

**Recorded, not queued.** A malformed full replacement of a person's SPILL roles returns success with a tidying warning
and removes the role that was there; the additive form refuses the same input. The normal editor supplies only valid
choices, so this is a validation decision for AUDIT-15's review, not a defect item. A CSV blank keeps the existing
value, by design.

## AUDIT-AFTER · What the record-loss fixes and their review left

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**Queued 31 Oct 2026** from the AUDIT-1 to AUDIT-6 and AUDIT-10 reports and a read-only review of AUDIT-1 to AUDIT-5
(`Admin/Handoffs/active/AUDIT-RECORD-LOSS/` on the laptop). Not built.

### Why
Each fix kept to its item. These are the gaps the implementers and the reviewer named, gathered so a builder finds them.

### Build
1. The other Admin › person writes (Reset Password, Suspend, Role, permissions, Merge) refuse when the address has
   moved, as the in-place save does (`app:ip:wrong-account`).
2. People adds two listeners to `#view` on each visit.
3. The roster upload, Tidy Roster and the merge's kept-profile write still write a whole profile from an early read.
4. A merge leaves the absorbed address in `goals_settings`, `email_owner_accounts` and an event's contact; its result
   card does not show `moved`; its same-challenge refusal names a recovery that has no screen.
5. Goals, rewards, badges, quiz and Compass tables are outside the backup: a restore loses none, a lost database would.
6. An unchanged restore moves every `updated_at`, so every account is fed to Badger SPILL again.
7. The restore preview counts per store; it does not name the account and the key.
8. A merge into a member, and a restore of an older backup, can still carry a directors-only grant (inert on a member).
9. Theme saves, `ovimg:` images, the other writers of `overrides`, and `adminSaveTrainingPlan`,
   `adminImportTrainingPlan`, `adminDeleteRequirement`, `ensureBuiltInTraining` and `dropReqNoteOverrides` still write
   whole rows without the AUDIT-6 guard.
10. People sorts tied names in no defined order; sort by name, then address, in both halves.
11. Every lock added in AUDIT-5 is proved on PGlite, one connection: run the overlap cases once against a real Postgres.
12. The restore now orders people differently; a restore cursor saved before the deploy would resume at the wrong rows.

### Accept
- Each numbered line is built, or carries a written ruling, in this item.

### Files
`netlify/actions/people.mjs` · `netlify/actions/content.mjs` · `netlify/actions/training.mjs` ·
`repo/assets/js/app.js` · the suites named in each AUDIT item

### Lane
STANDARD, batched; lines 3, 8 and 11 are CAREFUL.

**Built in the session-10 aftermath batch, 11 November 2026. Line 1 `96027b1` — every Admin › person write refuses when the address has moved, as the in-place save does (browser_check AUDIT-1 case 7: each write armed on one person, the address moved without a redraw, the confirm pressed — nothing sent, the refusal said, neither row changed; 142/0). Line 2 `1b40b6c` — the People directory's two view listeners are bound once, so revisits no longer stack them (suite_safety). Line 10 `fa45ba2` — People sorts tied names by address, in both halves (suite_safety). Ruled on, not built: line 5 (backup scope — his infrastructure call), line 6 (restore re-feeds SPILL — a behaviour change with cross-site consequences), line 8 (a directors-only grant carried by merge and restore — a permission change, his call), line 11 (needs a real Postgres; only PGlite exists here), line 12 (depends on deploy order). Full notes in `_run/session10-aftermath-report.md`.**

## MAIL-REDESIGN-AFTER · Four decisions the Admin › Email redesign left for Nicholas, and one live read

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**Queued 30 Oct 2026 by the build session** (`_xfer/Email admin redesign 2026-10-30/REPORT.md`, PROPOSED). Steps 1 to 4
answered by Nicholas on 30 Oct 2026 (multiple choice in a claude.ai session) and done; step 5 open.

### Why
The build of MAIL-GOOGLE-READY, MAIL-NETID and MAIL-ADMIN-REDESIGN took four calls it could not settle alone, and one
check it could not finish. Each is small; none blocks the push.

### Build
1. **`repo/assets/email/bss-signin.png` stays until no stored email names it.** Welcomes already sent, and the Email
   Log's stored copies, load it from the live site. Move it to `archive/` once the last sent row that names it has
   passed `MAIL_RETAIN_DAYS` (a `SELECT count(*) FROM mail_outbox WHERE html LIKE '%bss-signin.png%'` that reads 0).
   **His answer, 30 Oct 2026: retire it after 12 months.** The picture stays until that count reads 0. No change now.
2. **The invitation's step 3** (`netlify/lib/invitecore.mjs` `step3`, "Choose a password") — finishing an invitation
   still sets a password (`netlify/actions/invites.mjs`). Ask him as a choice: keep the password step; or let an
   invited wisc.edu account finish through Google, which is a backend change, not a rewrite.
   **His answer, 30 Oct 2026: keep the password step.** No change.
3. **"Only the Email Senders"** on the Events volunteer pane (`repo/assets/js/pages/events.js`,
   `ev:vol:ml-only-senders`) still uses the old name; the refusals and the change log now say Who Can Send. Ask: rename
   to "Only Who Can Send", or keep it.
   **His answer, 30 Oct 2026: rename it to "Only Who Can Send".** Done under the same key. The old wording had one source
   copy (`events.js`) and no server copy; the 16 Oct 2026 entry in `repo/modules/changelog.json` keeps the name the
   list had when it shipped.
4. **"No setting matches."**, the editor's empty Find a Setting, is new copy not in the approved preview. Ask: keep it
   or word it otherwise.
   **His answer, 30 Oct 2026: "No Matching Settings".** Done under the same key (`app:mla:find-none`).
5. **Read the live `overrides` for the keys this build changed or retired** — `app:mla:n-no-signin`, `srv:opens:owner`,
   `srv:opens:owner-send`, `srv:opens:owners-super`, and the page's old setting-row keys (`app:mla:*` that the page no
   longer draws). A stored override still wins over the new text. Add `ev:vol:ml-only-senders` and
   `app:mla:find-none`, reworded under their old keys on 30 Oct 2026.
   **Open, 30 Oct 2026.** Not read: the `overrides` action is `user` tier, the database needs a connection string, and
   the Netlify connector runs no query, so no route reads it without a credential. Nicholas can paste a connection
   string in person, as on 30 Oct.

### Accept
- Each of the four questions was put to him as a multiple-choice question and his answer is written under it here.
- The live overrides read (5) lists every key named above with what is stored, or "none".

### Files
`repo/assets/email/bss-signin.png` · `netlify/lib/invitecore.mjs` · `repo/assets/js/pages/events.js` ·
`repo/assets/js/app.js` · `QUEUE.md`

### Lane
SMALL — questions first, then at most a string or a file move each · overnight: the live read and the questions only.

## ADMIN-CLARITY-AFTER · What the Admin clarity build left

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**Line 10 closed, 6 Nov 2026 (Connect Session 4): nothing to re-point. Published in dbca5ea, 7 Nov 2026 (his push; he reported Netlify Published).** ADMIN-A6 kept Details on Individual Account's overview (`OP_PARTS` in `repo/assets/js/app.js` is sign-in, access, training and goals), and AUDIT-1's checks pass there: the browser leg's 92 passed, 0 failed on e0fb3d4.

**Queued 31 Oct 2026** from the reports of ADMIN-A3, GOALS-PROGRESS-WITH-GOALS, ADMIN-A4, the five ADMIN-A6 batches and
CONNECT-STATUS-AND-CONNECTION-HEALTH. The reports are in `Admin/Handoffs/done/ADMIN-CLARITY-2026-10-31/` on the laptop. Not built.

### Why
Each build kept to its item. These lines are the gaps its implementer named, gathered here so the next builder finds them.

### Build
1. Volunteer Email: when every key in a send is already held, the send answers `repeated` and writes no second
   `vol_audit` row, in both halves.
2. Add `#/admin/volmail/setup`, and every other address added on 31 Oct, to `gates/skeleton-exemptions.json` or give
   it a skeleton. The skeleton gate is in the long suite and did not run.
3. Not driven: the guided Message Volunteers flow against the real server through `ops/dev.mjs`, and edit mode on the
   new Volunteer Email screens.
4. Goals Progress shows a director roster-wide totals ("41 of 48" for one directorate). Scope them in
   `adminGoalsProgress`, in both halves.
5. Not driven: completing a goal, as opposed to removing one, through Goals Progress's grouping refresh.
6. Event Types, Event Roles and Event Rooms tell a director "This page shows <directorate> only". That is untrue of
   these shared lists.
7. `docs/VOLUNTEER-SIGNUPS.md`, `docs/RUNBOOK-backend.md`'s Backup paths, and `repo/modules/help.json`'s "Open Restore Points" (which
   could go to `#/admin/backup/points`) still describe the old screens. A Version History entry for the Admin clarity
   changes is due with the release.
8. Not driven at 320: the event editor's Staffing and Message row inside the dialog, and Roles or Presets with a row
   open.
9. The Mock's `adminPerson` leaves out `area` and `areaCatalogue`, which the server returns.
10. Details as its own part of Individual Account needs AUDIT-1's check in `ops/browser_check.mjs` re-pointed, once that
    file holds no one else's uncommitted work.
11. Training Items shows the Badger SPILL AI Policy as "Unassigned", because `assignSummary` ignores `assign.spill`.
12. `adminAwardBadge` refuses a badge that cannot be awarded, but not one that is unavailable. The screen offers only
    available ones. Tightening the server is a permission question for him.
13. Resources' "Choose a CSV file" and Backup's "Restore This Point" have no explicit key; both predate this build.
14. `gates/rules.mjs` crashed on `4470f51` and on several later commits (a `page.click` timeout after 86 to 99
    surfaces). Where it finishes, it reports 2 P1 colour bars in `repo/assets/css/public-sso.css`, which nothing in
    this build touched.
15. A Live overrides read, like MAIL-REDESIGN-AFTER's line 5. Before the push, read the stored value of every key whose
    default text or position changed:
    - `app:top:vol-mail-note`
    - the three retitled Events keys
    - `app:onePerson:acctHow` and `app:onePerson:pause-ok`
    - `app:modvis:confirm-open`, whose old default was false
    - `app:rca:add-b`
    - the positional `auto:` keys under `admin/rw…`, `admin/notice`, `admin/resources` and `admin/backup`, and the five
      People `auto:` keys the reports name
    A saved value keeps the old words. A saved value on a moved `auto:` key stops applying.
16. Sign-In Settings (`signinsettings`) was not reviewed under ADMIN-A6.
17. Volunteer Email's Email Setup and Delivery view (`volMailSetupBlock` in `repo/assets/js/pages/events.js`) has no link to
    Health beside its warnings.
18. A pause made inside an Apps Script returns before it checks in: the sender's `turnSendingOff` and the feeder's
    script-side `PAUSED`. Health and the Status page then read Check-In Overdue or Unknown, not Paused. The fix is in
    `tools/apps-script/mail-sender.gs` and `newsletter-import.gs`, and he pastes it into Apps Script.
19. No public page links to the Status page. Whether to link it, and from where, is his call.
20. Health's "Down" for the database is proved on the Mock only. On the live site, a database that is down fails the
    session read first, so the pane shows "Unable to Load Health".
21. Unproven until live: production Blobs, the per-instance hold on the public answer, and the cost of one Blobs write per
    timer check that reaches the database.
22. `ops/suite_volunteer.mjs` § 6 crashes when it runs between about 19:00 and 21:15 Chicago on the evening daylight saving
    ends. Its "late event" (six hours ahead) falls in the repeated hour, 01:00 to 02:00 on 1 Nov 2026, and `join` reads
    `roles[0]` of an event that has none. It crashed on `4470f51` too, at the same minute. Find whether saving a shift in
    the repeated hour is refused (and say so to the person) or silently dropped, then make the suite step past that hour.

### Accept
- Each numbered line is built, or carries a written ruling, in this item.
- Line 15 lists every key named there, with what is stored or "none".

### Files
`netlify/actions/volunteer.mjs` · `netlify/actions/goals.mjs` · `tools/apps-script/mail-sender.gs` ·
`tools/apps-script/newsletter-import.gs` · `netlify/actions/recognition.mjs` · `repo/assets/js/app.js` ·
`repo/assets/js/pages/events.js` · `gates/skeleton-exemptions.json` · the docs named in line 7

### Lane
STANDARD, batched. Lines 4, 12 and 18 are CAREFUL: the first changes what a director's figures count, the second changes what the
server refuses, and the third changes a timer he pastes into Apps Script. Line 15 needs a connection string that he pastes in person.

**Built in the session-10 aftermath batch, 11 November 2026. Line 6 `a6e4b22` — verified already correct, no words changed: Event Types, Event Roles and Event Rooms sit in the events group, and the pane head gives that group "Director. Access includes all directorates." — seen live as a Programs director on 11 November 2026 (People, where it is true, showed "This page shows Programs only"), and two checks added to `ops/suite_safety.mjs` to hold it. Line 22 `2996887` — the finding is recorded at `ops/suite_volunteer.mjs` §6: a shift inside the repeated hour is not refused and not dropped (probed: four such shifts on 1 Nov 2026 all save, and volEvent hands back the role); the suite's own end-time string fell behind its start across the fall-back, that save was refused with its sentence said ("Unable to Save. End time must be after start time."), and the suite now steps past the repeated hour (104/0). Ruled on, not built: line 12 (badge availability tightening — his permission call), line 15 (needs a connection string he pastes in person), line 19 (whether to link the Status page — his call).**

**Session 11, 11 November 2026 — two more lines closed. Line 9 is fixed: the Mock's `adminPerson` now returns `area` and `areaCatalogue` beside the record, as the server's does, so the one-person screen in the preview draws the same area list the server will honour (parity holds at its standing 2 P2 findings, both pre-existing orphans). Line 11 closed on evidence: `assignSummary` has rendered an `assign.spill` item as "Badger SPILL" since `00027b5` (ADMIN-A6), built in the same wave this list reports on; the stale sentence in `modvisAssigned`'s comment that said the opposite is corrected in the same commit. The remaining lines stand as recorded — 4 is CAREFUL and changes what a director's figures count, 18 is a paste he makes in Apps Script, 20 and 21 are live proof, and 1, 2, 3, 5, 7, 8, 13, 14, 16 and 17 were not driven this session.**


## SESSION3-AFTER · What session 3 of the queue left

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**Queued 2 Nov 2026** from session 3's builds (STATUS-CAN-SAY-DOWN, AUDIT-7 to 16, the website's seven inbox items). Not built.

**Lines 2, 3 and 15 done, 6 Nov 2026 (Connect Session 4). Published in dbca5ea, 7 Nov 2026 (his push; he reported Netlify Published).** Line 2: AUDIT-11, AUDIT-13 and AUDIT-15 run in `ops/browser_check.mjs` (section SESSION3-PROOFS), adapted to ADMIN-A6's Edit One Resource pop-up and to the check's one-session proxy; 133 passed, 0 failed. Line 3: the Mock's halves of AUDIT-15, the team page card and the Wall of Support pane run in the same file (section MOCK-TWINS) on the folded preview, inside `npm run check --browser` rather than a cut-from-source suite. With the six fixes removed at once (contact refresh, the Limits field, each line's own Keep or Remove, and the Mock's SPILL Admin removal, contact check and note status), 8 lines failed across all six. Evidence: `Admin/Handoffs/active/QUEUE-COORDINATION/browser-check-*-2026-11-06.txt`. Line 15: a third review read def8b30 at e50dc06. Its fixes (a) and (b) are correct, and (c) is correct for saves through its own action. What it found is lines 16 to 19 below (`QUEUE-COORDINATION/THIRD-REVIEW-def8b30-2026-11-06.md`).

**Lines 1 and 8 done, 2 Nov 2026, after his publish of `b9d7ebd` (Netlify deploy `6ae958cf58d3b9e06ede7cc7`). Line 1: `Admin/Handoffs/Exchange/to-public/CONNECT-SESSION3-LIVE-2026-11-02.md`, which also covers the `site.edit` and `site.publish` wording. Line 8: at 21:56 Chicago `publicStatus` answered `operational` for every part, the website included; a real outage stays unproved.**

### Why
Each build kept to its item, and three files could not be touched while another session holds uncommitted work in them. These lines are what remains, gathered here so the next builder finds them.

### Build
1. After he publishes, leave one item in `Admin/Handoffs/Exchange/to-public/` saying `publicTeam`, `publicWallNotes`, the three resource reports and the `forms.switch` scope answer on the live site, with the commit. Its replies told the website to wait for that. The website then builds the `wall-note` form.
2. Move three browser proofs into `ops/browser_check.mjs` once that file holds no one else's work: AUDIT-11 (`contacts.mjs`), AUDIT-13 (`resource-editor.mjs`) and AUDIT-15 (`role-preview.mjs`), all in `_work/bss-intranet/session3-proofs/` on the laptop. ADMIN-CLARITY-AFTER line 10 waits on the same file.
3. The Mock's half of AUDIT-15, the team control and the Wall pane are proved only by one-off runs on the folded preview (`mock-role.mjs`, `mock-team.mjs`, `mock-wall.mjs`). A cut-from-source twin test, as `ops/suite_forms.mjs` has for its actions, would hold them.
4. The chart's search box finds only line-management nodes, so typing an advisor's name says Nobody matches. AUDIT-9 fixed Find Me and the chart's focus only.
5. Associate directors sit in People's Staff group with the Associate Director label, and the account helper reads them as Director. AUDIT-8's Accept said they "still" show under Executive & Directors, which was not so when measured. Whether to move them is his call. **His ruling, 11 Nov 2026: they stay — associate directors remain in People's Staff group, and the shipped behaviour (1008235) stands. This line is closed.**
6. Search Tags are read-only on Edit One Resource, because only the CSV import builds the search words from them. Editable tags need the save path to rebuild `terms`.
7. Edit One Resource still saves the whole library through `adminSaveResources`, so two directors editing different resources can overwrite each other. The card's pop-up already saves field by field through `adminSaveResource`.
8. After the publish, read the Status page live: the website part should read Working once anything reaches the database. Production Blobs and a real outage are unproved. His decision, 2 Nov 2026: the privacy notice stays as it is for the team page, offered and declined.
9. The team page's Admin record of a change is a Change History row, with no count badge. `credentials`, `order` and `aliases` are in `bss.team/1` and Connect holds none of them. `/p/*` is a new address the function answers, unsigned, for shown people's uploaded photos only.
10. PREPUBLISH-REVIEW item 4 stays where it is: ADMIN-CLARITY-AFTER line 4.
11. A Version History entry for this batch is due with the release, as ADMIN-CLARITY-AFTER line 7 says of the batch before it.
12. Edit One Resource has no step-by-step of its own for the fields added, and its labels stay stacked as that screen's other fields were. The list's ✨ still covers the original fields.
13. An opened answer's Confirm or Remove on a letter redraws the pane, and that drops an owner, date, status or note not yet saved, with only the toast to show for it. Status and note already behaved this way. Fix: carry the four values through the redraw. Found by the second review, 2 Nov 2026; low, because the words are typed again in one place.
14. Change History is open to every director, so a save on a hiring form's answer shows a director who cannot read that form its reference, form title and status (as before), and now its owner's address and due date. No applicant's words or address. PLAT-C5 Slice 1's second acceptance line asks for the old and new owner in that row, and `ops/suite_forms.mjs` section 10 keeps the answer's words out. Routine call, 2 Nov 2026, to follow that line; to reverse it, blank `prev` and `next` on `public_form:` rows for a reader who may not read the form, in both Change History reads and the Mock.
15. The second review ran on 102282b, before its fixes, and read the code without running it. The fixes have tests and proofs, each broken in turn, and no third review. The 320 and 390 widths rest on `_work/bss-intranet/session3-proofs/mock-owner.mjs`, a one-off run on the preview, because `ops/browser_check.mjs` holds another session's edits (line 2).
16. An account merge moves a website form answer's owner without touching `updated_at` (`adminMergePeople` in `netlify/actions/people.mjs`), and the merge is several statements, not one transaction. A status-only save that overlaps the merge writes the absorbed owner back; the delete that follows leaves the answer with no owner. A save after the delete fails with a foreign-key error shown as a general failure. A plain account removal does the same. Fix in both halves: touch `updated_at` on the move, and write `owner` only when the save names it. Third review, 6 Nov 2026; minor to moderate.
17. `adminSetPublicSubmission` compares `updated_at::text` with the stamp it read, which depends on both statements' sessions sharing one TimeZone. Compare as `timestamptz`. Minor.
18. `adminSetTier` with `listed`: an account deleted or merged between the read and the write is told to reopen the list, not that there is no matching account. The Mock checks the last Super Admin before the stale list and the server checks the stale list first: one order in both. Minor.
19. Tests: an area-only overlap for `adminSetTier` (it needs a `rigOverlap` hook in `adminSetPersonArea`), and an overlap in `ops/suite_forms.mjs` section 8b staged so the test names which guard refused. Minor.
20. In `ops/browser_check.mjs` only, a page that had saved the resource library and was reloaded after other sign-ins through the one-session proxy started Edit One Resource from the library as shipped, and its next save was refused as somebody else's change. The same steps on a plain local server, with the same fields and a second sign-in by the same account, saved correctly. SESSION3-PROOFS signs a fresh page in for each read and for the clearing. Not explained.

### Accept
- Line 1: the website session's next start finds the item, and its reply turns the exports on.
- Lines 2 and 3: each proof runs in `npm run check --browser` or its suite, and fails with its fix removed.
- Lines 4 to 9: each is built with its own Accept lines, or carries his written decision.

### Files
`Admin/Handoffs/Exchange/to-public/` · `ops/browser_check.mjs` · `repo/assets/js/app.js` · `netlify/actions/content.mjs` · `ops/build_resources.mjs` (read)

### Lane
STANDARD, batched. Line 5 waits for him. Line 8's live read waits for his publish.

**Built in the session-10 aftermath batch, 11 November 2026. Line 16 `a134483` — a merge touches updated_at when it moves a website form answer's owner, and a save writes owner only when it names it, in both halves; a plain account removal is covered the same way (suite_forms §8b). Line 17 `4830280` — the stamp is compared as timestamptz, not text. Line 18 `587b90b` — one refusal order for a role save in both halves, and a listed save whose person was merged away mid-write is answered "No matching account." (suite_safety). Line 4 `f037224` — the org chart's search finds advisors and partners too, not only line-management nodes (suite_org). Line 13 `5b477e9` — verified already fixed: ADMIN-A6's draft machinery (548244a) already carries the unsaved owner, date, status and note through a letter redraw; the queue line was never closed, so a durable proof was added to `ops/browser_check.mjs` instead of a change (144/0 when added). Ruled on, not built: line 5 (associate directors' grouping — his call), line 11 (a Version History entry — a separate item whose wording goes to him first).**

# Current requests — 3 November 2026, queue interview

### Later implementation authorization — 3 November 2026

Nicholas subsequently authorized isolated implementation/testing, starting with P1 and then further queue work, with Claude verifying and publishing. This supersedes the intake’s earlier queue-only boundary for that phase. Codex does not publish or change live accounts, sending, timers or settings. The dated local progress below and the current build handoff distinguish implementation from release; earlier queued-only labels remain intake history.

Nicholas explicitly requested queue updates only. These are not implementation, publication, sending or live-setting
changes. The current amendments near ADMIN-A2, ADMIN-A4, ADMIN-A6, CH-7 and CONNECT-STATUS-AND-CONNECTION-HEALTH preserve
their older history but control the new work. **CONNECT-PUBLIC-DELIVERY-P1 is priority one**, ahead of other open
implementation work. Other requests have no new relative priority. PLATFORM-REVIEW remains last.

## CONNECT-SPILL-LINKS-MOTION · Animated links to SPILL and SPILL's icon animations in Connect

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**Bounded progress 3 Nov 2026:** the SPILL website entry on Home and the SPILL page got the animated link treatment locally (destinations, labels, icons, editability and role context preserved; the slice reviewed and committed as `e609ac6`). **Owner reaffirmation, 3 Nov 2026 evening — the full scope remains OPEN:** Nicholas requests the full SPILL icon animations **across all icons throughout Connect**, including navigation, Admin, buttons, editors and pop-ups; the published SPILL-link nod is bounded progress, not completion. A local full-motion batch implements the shared icon-part adapter/driver and all five wide-logo moves, with a reviewed mapping over all 116 bundled sprite/editor/Skills keys and direct control glyphs; seven ornamental Home bookmark illustrations and arbitrary custom artwork remain static by design. Still to do: inventory every icon consumer, map equivalent SPILL path-part motions, and name the unsupported or unmatched icons. Full text in the archived copy.

**Narrowing, 12 November 2026 (owner ruling, branch `anim-narrow-2026-11-12`):** the owner directed that clicking around no longer sets the icon animations off, and that icons which do not need animation lose it. In `repo/assets/js/icon-motion.js` the press handler that played every icon inside whatever control was pressed is removed; a kept icon now plays once when its slot first becomes visible in the session (re-renders do not replay it) and replays only when the pointer enters, or focus lands on, that icon itself. 105 bundled keys judged labels (navigation, settings, link, card, toolbar and guide glyphs) are static by an explicit `STATIC_ICONS` set — artwork untouched. Kept animating: check, bell, eye, eye-off, copy, download, upload, share, alert, sparkle, the Skills completion checks, and — flagged for the owner's own call — the Skills brand mark and the SPILL wide logo. Full inventory with a reason per icon, probe counts before/after, and the veto list: `Admin/Handoffs/active/CONNECT-ANIM-NARROW-HANDOFF-2026-11-12.md`. The full 74-step check is owed on the merged tree in Connect merge pass 2. **Merge pass 2 published 12 November 2026 (main `95637d4`) with the full check on the merged tree green — the check ran there, and the narrowing is live.**

### Lane
CAREFUL.

## SPILL-CONNECT-ENTRY-N6 · One Connect-owned sign-in entry for SPILL

**Ruled Keep, 15 November 2026 — recommendation accepted.**

### Local candidate progress — 3 November 2026

Claude review, 3 November 2026: the slice described here was independently reviewed and is committed on `main` as `e609ac6` with all uncommitted work preserved; the complete local check passed on that source (details and limits in the [current build handoff](../Admin/Handoffs/active/CONNECT-QUEUE-BUILD-HANDOFF-2026-11-03.md)). Published 3 Nov 2026 as `9b131d7` (Netlify deploy 6aea6ba4, migration 040 applied); read-only live checks passed. Signed-in and real-person behavior is not yet verified live. Any scope named as open here stays open.

The frozen reviewed Connect-side N6 companion is integrated in the isolated candidate, preserving current canonical spill-sso wording and the Authenticating fallback. Eligible Google/password session reuse and generic Connect mode have actual-handler/local-browser proof within the sign-in batch. No active SPILL candidate, real service, live setting or account was edited. Coordinated verification against SPILL's final candidate and publication remain OPEN; recheck that owner's current handoff before integration.
Source, exact verification/commit state and release limits: [current build handoff](../Admin/Handoffs/active/CONNECT-QUEUE-BUILD-HANDOFF-2026-11-03.md). Nothing from this build was pushed or published.

Queued 3 November from the queue-only Exchange request SPILL-CONNECT-ENTRY-2026-11-03. Companion: SPILL START-HERE N6 and its dated decision. No relative priority is added; P1 remains first and PLATFORM-REVIEW last.

Agree a generic Connect-owned request so SPILL offers one Sign In with Badger Supports Connect button, uses eligible Google or password sessions without a second SPILL email prompt, and otherwise authenticates once at Connect. Retain the hidden SPILL Admin password recovery route and legacy callback safety. Reconcile the reviewed N6 companion against current dirty SSO/welcome source before integration. The isolated local integration described above does not establish deployed compatibility.

Preserve signed provenance, state/nonce/PKCE, validated return, account status, notice/agreement gates and SPILL grants. SPILL keeps confidential-access ownership. Distinguish authentication from handoff completion; ordinary polling adds no activity flood. Never collect a second set of credentials or widen access.

Accept with fictional Google/password fresh/reused sessions, callback/resume and refusal/cancel cases on both sides. Queueing sends nothing and changes no account, setting, live authentication or publication. Scope the real backend, Mock, shared doors and SPILL contract together; preserve other sessions’ work. Current source/evidence and pending integration: ../Admin/Handoffs/active/SPILL-QUEUE-BUILD-HANDOFF-2026-11-03.md and the Connect build handoff.

Lane: CAREFUL, coordinated implementation still OPEN.

## CONNECT-SPILL-PAGE-DESIGN · Redesign Connect's SPILL page using the SPILL website as reference

**Ruled Keep, 15 November 2026 — recommendation accepted.**

**Owner approval, 3 Nov 2026:** Nicholas chose **Working Desk** as the base, 17px button text and the quiet flag-and-label action, with the conversation visual element and the pink box as accents — and, after viewing the revised masthead and forms order, said “Okay this looks good” and asked for a complete handoff to start building in a new session. The approved port reference is `Admin/Handoffs/active/CONNECT-DESIGN-INTERVIEW/SPILL-WORKING-DESK-2026-11-03.html`. A local presentation batch ports the Working Desk masthead, conversation/pink accents and the Training → Your Forms → Featured Resources order, using Connect controls and the real wide SPILL asset, with existing cards, link overrides, edit keys and the server-gated coordinator desk preserved. **Carryover register (his request, 3 Nov evening) — these remain queued under their own IDs:** CONNECT-SPILL-LINKS-MOTION (full motion), CONNECT-STATUS-AND-CONNECTION-HEALTH (persistent Status edits), CONNECT-NOTIFICATION-SETTINGS (notification emails), ADMIN-A6 (Website Forms connection checks). Full text in the archived copy.

### Lane
CAREFUL.

# Explore Campus, shared resources and Version History — 10 November 2026

Nicholas's request of 10 Nov 2026, **queue only**: no implementation, publication, live setting, sending or
sibling-repository edit. Every item below is **Status: Proposed / Not Implemented** and carries `overnight: no` until
Nicholas selects it. Development, publication and operational activation stay separate states. No relative priority
is assigned; CONNECT-PUBLIC-DELIVERY-P1 stays first and PLATFORM-REVIEW last.

**Selected 11 November 2026, by his ruling of that day: EXPLORE-X, EXPLORE-C and EXPLORE-D are APPROVED for build on
the Connect side, taken in dependency order from Session 13 on. The website companions (items 40–45) are approved on
that side too. EXPLORE-E-SPILL-LIBRARY-CONNECT's feed half rides on EXPLORE-X's Build 2, which already names SPILL's
existing resource feed; SPILL's own side stays sequenced after Connect's, as ruled.**

Companion entries, same IDs: the website's `WORK.md` items 40–46 with full entries in
`Public Website/site/docs/EXPLORE-CAMPUS-QUEUE-2026-11-10.md` (EXPLORE-HUB, A, C public half, F, G, I,
CHANGELOG-PUBLIC-RECONCILE); SPILL's in `Admin/Handoffs/Exchange/to-spill/EXPLORE-CAMPUS-AND-CHANGELOG-QUEUE-2026-11-10.md`
(EXPLORE-E-SPILL-LIBRARY, SPILL-CHANGELOG-OPEN-1 to 5).

**Dependency order, without cycles.** EXPLORE-X (Connect) → EXPLORE-C and EXPLORE-D (Connect) → the website's C and
G, and SPILL's E (consumers). Consumers never write back; Connect never depends on a consumer being built.

**Reconciled, not duplicated.** BLK-FIND (O34 per-field override, O37 who and when) is the existing home for the
finder's override and audit gaps, and EXPLORE-C builds on it rather than restating it. RESOURCES-REPORT-FLAG and
CONNECT-FIND-BY-TASK's Resource Suggestions keep the existing suggestion/report path. VERSION-HISTORY (v1.2.0,
shipped 16 Oct) is history; CONNECT-VERSION-HISTORY-RETRO is the new work after it.

## EXPLORE-C-RESOURCE-FINDER · Enhanced Resource Finder, Connect half

**Ruled Keep, 15 November 2026 — recommendation accepted.**

### Why
Students should find Badger Supports resources and relevant UW KnowledgeBase articles (https://kb.wisc.edu/kbGuide/71945)
in one search, clearly labelled, without losing the organization's own descriptions or editing workflow.

### Build
1. The Connect finder (`#/resources`, `renderFinder()`) and the shared export include approved KB articles, each
   labelled by source and publisher, with the official article link and review information.
2. A new resource of either source is added only after an authorized student-staff approval (EXPLORE-D queue);
   existing resources and their descriptions keep today's editing path, overrides and history.
3. Results usable on phone and desktop: 320, 375, 1024, 1440 (also closes the measurement gap BLK-FIND O39 names).

### Accept
- Fixture: one existing resource and one approved KB article both appear, each with source, publisher, official
  link and review date; an unapproved KB article does not.
- Existing resource descriptions are byte-identical before and after.
- Keyboard and screen-reader pass; widths above with no horizontal scroll.

### Files
`repo/assets/js/app.js` (finder), `repo/assets/css/intranet.css`, `netlify/actions/content.mjs`, `repo/modules/resources.json`,
generated copy/admin indexes, `MAP.md`.

### Lane
STANDARD, after EXPLORE-X. Proposed / Not Implemented. **Approved for build by his ruling of 11 Nov 2026.**

**BUILT and closed, Session 13, 11 Nov 2026** (commit bf239b4, app.js only; the export half of Build 1 was
EXPLORE-X's projection, commit c26e65c). What stands: `visibleResources` — the one list every finder surface
reads — now also excludes any row whose `approvalStatus` is set and is not `approved`; the flagged super-admin
view still returns everything, so an unapproved row can be worked on and brought back, and the hidden rule is
unchanged. A `uw-kb` row's card carries two plain-label chips in the shipped chip shape (no new CSS): the source
(key `find:kbLabel`, shipped words "KnowledgeBase") and the record's publisher. The details dialog for a KB row
adds Official Article (the record's `officialUrl`, falling back to its `url`), Reviewed (the record's review
date and reviewer role) and Referral (the record's own referral text, shown only when it adds words the summary
does not) — KB rows only; the standing rule against per-card dates on ordinary rows is untouched, and an
ordinary card's markup and description are word-for-word as shipped. Search finds a KB row by its article
number and publisher as well as by its name and summary. Nothing in `resources.json`, `content.mjs` or the CSS
needed to change: the record fields are EXPLORE-X's, the library's editing path, overrides and history are
untouched, and no migration was needed. Checks: narrowed gate green (resources, parity, editable 237/0,
render, search judgments 48/0). Driven in the folded preview with two fixture rows folded in and removed again
afterwards (approved kb-drive, pending kb-pending), 16/16: as a member the approved article renders with both
chips, the pending row never renders — including searched by name — the article is findable by its number, the
dialog carries all three lines with our referral words separate from the source summary, and an untouched
shipped card's summary is byte-identical to the library text; as a super admin the pending row still appears
in the flagged view. Two Accept lines are NOT claimed by this build: the keyboard and screen-reader pass rests
on the render gate's standing coverage plus the drive (no separate pass was run), and the four widths (320,
375, 1024, 1440) are BLK-FIND O39's measurement, which his ruling of 11 Nov 2026 assigns to the coordinated
merge pass on the merged tree. MAP.md not regenerated (standing instruction).

## EXPLORE-D-RESOURCE-FRESHNESS · KnowledgeBase freshness checks and a review queue

**Ruled Keep, 15 November 2026 — recommendation accepted.**

### Why
Approved KB articles change, move or disappear, and useful new ones appear. Nobody should have to check by hand, and
nothing should overwrite approved referral guidance without a person deciding.

### Build
1. A scheduled check (existing quiet scheduler, no new paid service) of approved KB articles for content change,
   removal and inaccessible links, and a discovery pass for potentially relevant new UW articles. Verify the KB's
   terms, rate limits and any feed/API before building; fetch politely and cache.
2. Discoveries and material changes go to an Admin review queue recording: source, detection date, previous state,
   proposed change, review status (open, approved, declined, superseded), reviewer role and decision time.
3. Authorized student staff approve new entries and changes to organizational guidance; the capability is a grant in
   the existing permission model, not a new role system.
4. Deduplicate by article id plus content fingerprint; an unchanged or already-open finding raises no new alert;
   a declined finding is not re-raised until the article changes again.
5. Never overwrite an approved referral description automatically; an approved upstream change updates source
   metadata only, and a description change is a separate proposed edit.

### Accept
- Fixtures: changed article → one queue row with before/after; removed article → one row and the resource marked for
  review, still shown with its last good link until a decision; repeated runs add no duplicate rows or alerts.
- An approval updates only what was approved; the referral description is unchanged unless that field was approved.
- A member without the grant cannot see or act on the queue (server-enforced, Mock parity).
- Alerts, if any, use CONNECT-NOTIFICATION-SETTINGS; off by default.

### Files
`netlify/lib/` (new freshness module), the scheduler entry, `netlify/actions/content.mjs`, a migration for the review
queue, Admin › Resources UI in `repo/assets/js/app.js`, `MAP.md`.

### Lane
CAREFUL — scheduler, database and editorial approval. `overnight: no`. Proposed / Not Implemented. **Approved for build by his ruling of 11 Nov 2026.**

**BUILT and closed, Session 13, 11 Nov 2026** (commit 6983fbb; ops/suite_kbfresh.mjs 34/0, registered in
ops/check.mjs). The KB first, as Build 1 required: the UW KnowledgeBase publishes a documented public
Articles API v2 (KB User's Guide docs 71945 and 69510) — externally-published documents need no key, a
removed article answers 404, an expired one carries its expiration date, and no rate limit is published.
The check is polite by construction: one fields-limited collection call per run for every tracked article
at once, an entity call only for an article the collection does not answer for, the last-seen state cached
in kv `kb_fresh_state`. There is no new scheduler: the sweep runs at the head of `kbClaimable`, which the
mail sender's ordinary beats call (reminders' arrangement), at most once a day, and `kbNextDue` joins
`mailNextDue` so the quiet layer knows the day. Findings land in `kb_review_queue` (migration 049, which
also adds the `kb_alert` outbox kind) with source, detection time, previous state, proposed change,
fingerprint, status (open, approved, declined, superseded), reviewer role and decision time. Dedupe is the
lib's one rule (netlify/lib/kbfresh.mjs): an open or declined row with the same article, kind and
fingerprint is not raised again, and the fingerprint carries the article's updated stamp, so any upstream
edit can raise it anew. A changed article raises two rows — `changed` (source metadata) and `changed-text`
(the source's summary) — because a description change is a separate proposed edit; approving writes only
what its row proposed, through the library's own versioned save, and no proposal anywhere contains the
record's referral. A removed or expired article is retired only on approval; until then the record stands
with its last good link, marked needs-review (`reviewState` on the record, which no surface acts on).
Discovery proposes `new` rows using the finder's own needs as search terms, only once the library carries
KB articles; approval adds the record with the EXPLORE-X fields and an empty referral for a person to
write. Who decides is the existing permission model, not a new one: the four actions (adminKbQueue,
adminKbDecide, adminKbSaveSettings, adminKbRunCheck) are tier "admin" and are named in the existing
resources grant in both halves — a member without the grant is refused by the router. The queue's card
sits on Admin > Resources with the alert settings (a switch and two addresses, off by default; while on,
one kb_alert email per address per Madison day, handed out only while the switch is still on). A KB outage
records its error on the settings and raises nothing. Driven in the folded preview, 8/8: the card paints
with its empty state, Run the Check stamps and reports, identical alert addresses are refused and two
differing ones save. MAP.md not regenerated (standing instruction). The session's full gate then caught three faults in this build — the client copy of the grants catalogue wrapped the resources line over two lines where its gate parses line by line, the KB fetch handed the exception's own words back in its result, and the queue's two kv keys (KBQ_KEY, KBQ_STATE_KEY) were unnamed in the stores check — all three fixed in `9c8d086` and re-verified (grants 26/0, stores 5/0, security clean, the suite still 34/0).

## EXPLORE-E-SPILL-LIBRARY-CONNECT · Supply the approved library to SPILL's supporter panel

**Ruled Keep, 15 November 2026 — recommendation accepted.**

### Why
SPILL's EXPLORE-E (its Exchange item) puts a compact resource panel beside the response editor. Connect's part is only
the data: the approved library with identifiers, referral guidance, source and review status.

### Build
1. Serve EXPLORE-X fields through the existing signed SPILL resource feed; no new endpoint unless the contract needs one.
2. Nothing from SPILL flows back: no submission text, search terms or case identifiers reach Connect.

### Accept
- Contract fixture: SPILL's feed carries id, title, referral guidance, official link, source, review status.
- Grep and contract test prove the feed request carries no case content.

### Files
`netlify/lib/spill-service.mjs`, the SPILL contract doc.

### Lane
SMALL, after EXPLORE-X. Proposed / Not Implemented.

**Built and closed, Session 15, 12 November 2026** (commit 7c9b587). The feed half rode on EXPLORE-X's
Build 2, as the 11 November selection recorded: `spillResourceExport` already serves the shared projection
(id, title, referral, official link, source, review status) through SPILL's existing signed feed, with no
new endpoint. What this item still owed was its own Accept proof, now in `ops/suite_public.mjs` §6x
(suite 305/0): the fixture KB article crosses SPILL's feed carrying all six fields; a request body planted
with case-shaped content (a submission text, a case id, search terms) gets the plain answer byte for byte;
and the `since` cursor — the handler's only read of the body — alone turns the answer to unchanged with no
resources sent. Nothing from SPILL flows back, by construction and now by test. SPILL's own supporter
panel remains SPILL-side work, sequenced after Connect as ruled.

## CONNECT-VERSION-HISTORY-RETRO · Version History catches up with the agreed retrospective labels

**Ruled Keep, 15 November 2026 — recommendation accepted.**

### Why
`repo/modules/changelog.json` ends at v1.2.0 (16 Oct) and holds v1.0.0, v1.0.1–v1.0.4 and the 0.x releases. The
November report (Drive, "Item 05 — 11.11.2026 - Report on Connect, Website & Administrative Tools", Appendix D)
records the agreed retrospective labels: **v1.0.0 Update 1 (21–27 August 2026)**, **v1.0.5** (4–7 Sept), **v1.0.6**
(10–16 Sept), **v1.3.0** (20–25 Oct), **v1.4.0** (30–31 Oct), **v1.5.0** (2–7 Nov), each organized by audience
(For members / For directors and administrators / Fixes). None of those is in the file.
**Labels approved by Nicholas, 10 Nov 2026:** all six above, including the display label "v1.0.0 Update 1".
**Prepared draft (7 Nov 2026):** `Admin/Handoffs/active/VERSION-HISTORY/Connect-review-draft.md` already holds every
release v0.1.0–v1.5.0 in Keep a Changelog form, with a sources-and-coverage appendix; its method is in
`projects/connect/PROJECT.md` beside it. Start from that draft, not from a blank page.

### Build
1. Add those releases from the prepared draft, checked against Appendix D, keeping its audience grouping, which matches `docs/CHANGELOG-HANDOFF.md` §5
   and §8 (`members`, `admins`, `fixed`). August 21–27 is its own entry, not folded into v1.0.0.
2. Label recorded development periods as such and production launches only where a deploy record proves one; invent
   no release dates, deployment confirmations or Git tags. Mark retrospective labels as retrospective.
3. Keep historical changes and open work separate; open items stay in this queue, not in Version History.
4. Put the wording to Nicholas before it ships, as v1.1.0 and v1.2.0 were.

### Accept
- `#/module/changelog` lists v1.5.0 first and v1.0.0 Update 1 between v1.0.0 and v1.0.1; the changelog check in
  `node ops/check.mjs` passes and "Running" matches.
- Every line names something visible on the site and traces to Appendix D or a commit.
- No entry claims a production date the Netlify deploy record does not support.

### Files
`repo/modules/changelog.json`, `ops/p6_changelog.mjs` if the label scheme needs it.

### Lane
SMALL, CONTENT (his confirmed words). `overnight: no`. Proposed / Not Implemented.

## SPILL-COMPANION-LIVE-VERIFY · Verify Connect's SPILL companion features against live behavior

**Ruled Keep, 15 November 2026 — recommendation accepted.**

### Why
SPILL's changelog (0.8.0 known issues) and the SPILL-QUEUE-BUILD handoff both record that live interoperability is
unverified: the one Connect sign-in entry (SPILL-CONNECT-ENTRY-N6), own-form status (CONNECT-OWN-FORMS-SUMMARY), the
new-supporter defaults, account behavior and production feature switches. SPILL 0.8.0 published `c11c326` on 6 Nov;
Connect's consumer must be live first.

### Build
1. A read-only checklist run with a fictional or consenting test account: sign-in round trip, own-form status shown
   in Training → Your Forms, account linking, and each relevant production switch read from the live settings.
2. Record per check: expected, observed, deploy ids on both sites. Report mismatches as new items; change nothing live.

### Accept
- A dated record exists with both deploy ids and a pass/fail per check, run by or with Nicholas.
- No real member record, setting or mail is changed by the check.

### Files
None in source; the record goes in the owning handoff.

### Lane
SMALL, `overnight: no` (needs a live sign-in). Proposed / Not Implemented. Mirrors SPILL-CHANGELOG-OPEN-3.

## CONNECT-VERSION-HISTORY-GATE · A release check that fails when Version History is missing a change

**Ruled Keep, 15 November 2026 — recommendation accepted.**

### Why
The 7 Nov package (`Admin/Handoffs/active/VERSION-HISTORY/`) ships `install.py` and `shared/version_history.py`: a
check that fails a release candidate when a member-facing change has no Version History entry or recorded exclusion.
Installing it writes a required step into this repository's root agent instructions.

### Build
1. Follow `shared/RUNBOOK.md` and `projects/connect/PROJECT.md`. Locate the existing release or closeout command.
2. Write a read-only projection of `repo/modules/changelog.json` to Markdown, test it against the source, then run
   `install.py --project connect --history repo/modules/changelog.json --renderer <projection>`.
3. **Before installing, put the exact diff to `CLAUDE.md`/`AGENTS.md` to Nicholas** (his ruling, 10 Nov 2026: queue
   now, approve the instruction diff later).

### Accept
- A fixture with a missing history entry fails the check; the same fixture with a recorded exclusion passes.
- The check runs inside the existing closeout command; nothing new is pushed or published.

### Files
`.version-history/`, the projection script, the root instruction files (after approval).

### Lane
SMALL, `overnight: no` (instruction change needs approval). Proposed / Not Implemented. Depends on
CONNECT-VERSION-HISTORY-RETRO.

---

## COMPASS-OFF-CAMPUS-MAP · A Compass game that places off-campus resources on a map

### Why
From Issue Report 6 of 26 October 2026 (General, #/resources): a member proposed a game like Badger Compass for resources off campus — emergency rooms, urgent cares, the tenant resource center, Madison public library, capitol services — where the player finds each one on a map. Recorded as a proposal only; not built.

### Build
Scope note (two lines): a new Compass format that shows a Madison-area map and asks the player to place or find off-campus resources on it, reusing the existing pin machinery at a wider map extent. Needs off-campus location records for each resource first, verified the same way campus locations are, plus a ruling on which off-campus resources are in scope.

### Accept
- The game plays end to end with the in-scope off-campus resources, and every placed location is verified against the provider record before it ships.

### Files
`repo/modules/compass-bank.json`, `repo/modules/compass-locations.json`, the Compass map assets.

### Lane
MEDIUM, `overnight: no` (new format; scope ruling needed first). Proposed / Not Implemented. From Issue Report 6 of 26 October 2026.

### Built (15 November 2026, branch `compass-off-campus-map-2026-11-15` — not merged, not pushed; joins a later Connect pass)
Built as **Find That Place!**, a third game on the Compass engine beside Badger Compass and Find That Building!: its own records (`repo/modules/compass-offcampus.json`, 17 places), its own question generator (`ops/compass_offcampus.mjs`, 68 questions), its own ledger source (`compass-offcampus`), leaderboard and page (`#/play/offcampus`). The campus map was widened to Madison (new source files in `docs/sources/campus-map/`, append-only for everything already drawn) so the places sit on the real map with both lakes. Scope as built: the State Capitol, Madison Public Library (Central and Monroe Street), Dane County Courthouse, City-County Building, Madison Municipal Building, the Tenant Resource Center (at its current office, 2510 Winnebago Street) and ten food pantries. Emergency rooms and urgent cares are NOT in it, under the standing ruling DEC-COMPASS-CRISIS (16 October 2026: no Compass question touches a crisis line or emergency resource) — the proposal named them, the ruling governs; flagged for Nicholas in the handoff. Every record was verified against its provider's own page on 15 November 2026. suite_compass 309 passed / 0 failed (new OCM-1/OCM-2 blocks beside FTB-1/FTB-2); bundle gate 194 passed / 0 failed. Handoff: `~/workspace/COMPASS-OFF-CAMPUS-MAP-HANDOFF-2026-11-15.md`. After it ships, the 17 records and 68 questions are approved in Admin › Recognition › Compass, as Find That Building!'s were.

**Closed 19 November 2026:** the branch merged at `113f0472` and shipped in Connect pass 4 (merge `070daf1d` at main, pushed; pass 4 live). The one step left is the Admin › Recognition › Compass approval of the 17 records and 68 questions named above, which is Nicholas's.

---


# Email links — 12 November 2026

# Safety Exit — 12 November 2026

# Queue update — 12 November 2026 · merge pass 2 published; what the next merge holds

**Merge pass 2 published 12 November 2026 — GitHub main `95637d4`; migrations 047–050 live.**
Everything the pass carried is DONE and live: the Project Dashboard lineage (its own section
above), the Mail Center (its own section above), the reminder profile link, the reminder footer
line, the public email toggle with the Team visibility ruling, email-copy (its own section above),
the Safety Exit (its own section above), the edit-button icon, and the icon narrowing. The strands
without a section of their own are recorded here:

- **Reminder profile link** (commit `b7874bf`): the profile
  reminder's button now reads "Edit Your Profile", and its destination was verified end to end:
  https://home.badgersupports.org/#/account.
- **Reminder footer line** (commit `3e7a42a`): both reminder kinds
  carry his words of 12 November 2026 as their last line — "You are receiving this notification as
  a Badger Supports Leader. Turn off email reminders in your account settings." A Templates
  override of the Last Line, if one is ever saved, still wins until it is cleared.
- **Public email toggle and the Team visibility ruling** (commit
  `f2039a2`, with the ruling applied at the merge): appearing on the public website is an ADMIN
  decision — a super admin can take a member off the public site entirely (`adminSetPublicOff`,
  no migration). The member's only choice is their email switch ("Show My Email on the Public
  Website", in My Account), and email display is ON by default. The old "Show My Profile" switch
  and the free-form Public Email field are removed.
- **Edit-button icon** (commit `dc993ab`): the floating edit
  launcher is a 36×36px circle carrying the pencil only.
- The coverage WARN on the merged tree (638 uncovered actions against the 425 baseline) was the
  owner's recorded publish call, noted in the publish file. Full record:
  `Admin/Handoffs/active/CONNECT-MERGE-PASS-2-HANDOFF-2026-11-12.md`.

## Built 12 November 2026 — merged in merge pass 3 (13 November 2026)

- **Goal reminder placeholders** (branch `goal-reminder-placeholders-2026-11-12`, `080a265`; merge `41461f5`). The
  goal reminder never supported {name} and never listed more than the single longest-waiting goal —
  and because a saved wording is applied only when its placeholder set exactly matches the
  built-in's, the wording the owner typed into the template editor could never have taken effect.
  The render path now receives the member's name and every active goal with its last-updated date
  (least recently updated first), the editor gains an "Each Goal" field, and the owner's wording of
  12 November 2026 is the built-in default: Subject "Reminder to Update your Goals on Connect";
  First Line "Hello {name}," and "This is a friendly reminder to update your goals on Badger
  Supports Connect."; the list line "Here are your goals, and when they were last updated."; Button
  "Update Your Goals"; the footer line above. The live template fields are empty, so the email
  takes this wording on publish with no live save needed. Handoff:
  `Admin/Handoffs/active/CONNECT-GOAL-REMINDER-PLACEHOLDERS-HANDOFF-2026-11-12.md`.
- **CSV file import** (branch `csv-file-import-2026-11-12`, `268fdd2`; merge `4a5f3b0`). The Project Dashboard's
  "Import from a spreadsheet" now takes a CSV file as well as a paste, through the same preview →
  counts → confirm path with identical downstream behaviour. The paste failure is diagnosed and
  fixed: a copy out of a spreadsheet arrives tab-separated, and the reader split on commas only;
  tab-separated paste is now accepted where it is safe. Handoff:
  `Admin/Handoffs/active/CONNECT-CSV-FILE-IMPORT-HANDOFF-2026-11-12.md`.
- **Settings containers** (branch `settings-containers-2026-11-12`, `0b44ad5`; merge `b8414bf`). One shared
  container pattern for settings groups (`.card.setgrp` groups, `.set-row`, `.set-actions`),
  applied to Report Alerts, Badger Compass settings, Points & Economy and Amounts and Limits —
  grouping and presentation only; no control, label, order or save behaviour changed. This is the
  containers pass of the Admin settings audit below. Handoff:
  `Admin/Handoffs/active/CONNECT-SETTINGS-CONTAINERS-HANDOFF-2026-11-12.md`.
- **Public sign-in restyle** (branch `public-signin-fix-2026-11-12`, `f7e437d`; merge `6beb014`). Connect's Public
  bridge card restyled in Connect's own design tokens, and the RUNBOOK gains its rows for
  `PUBLIC_SSO_SECRET` and `PUBLIC_SSO_CLIENTS`. No code on either side was wrong; the live fix is
  the Netlify variable under Owner actions below. Handoff:
  `Admin/Handoffs/active/PUBLIC-SITE/PUBLIC-SIGNIN-FIX-HANDOFF-2026-11-12.md`.
- **Editability** (branch `editability-2026-11-12`, `ecbd1af`; merge `18a3900`). 137 routes walked; 2,232 visible
  text runs — 706 editable, 1,349 owned, 177 chrome, 0 unowned. Three defect classes fixed, no
  wording changed: saved words under orphaned positional keys are now findable and resettable in
  the editor; saved words under retired named keys gain a search row; area-page stamped text is
  visible to a cold Search All Text session. This branch is also what resolves CON-5's fourth
  value (PRIORITY 5d). Handoff: `Admin/Handoffs/active/CONNECT-EDITABILITY-HANDOFF-2026-11-12.md`.

## Mail round 2 — built 12 November 2026

- **Mail round 2** (branch `mail-flatten-2026-11-12`, `85636e2`) — built 12 November 2026; in main ahead of the merge pass 3 merges. Admin › Mail is
  flattened: frequent settings (Reminders, Email settings, Templates, Report Alerts, Activity)
  reachable in at most two taps with a visible path; the tools expanded individually, as Events
  are; SPILL's mail-queue handling copied where it fits; a mail hold/pause and a per-kind reminder
  disable added; and the Reminders settings groups given containers. Handoff:
  `Admin/Handoffs/active/CONNECT-MAIL-FLATTEN-HANDOFF-2026-11-12.md`.

## Admin settings audit — what remains

Audit handoff: `Admin/Handoffs/active/CONNECT-ADMIN-SETTINGS-AUDIT-2026-11-12.md`. The containers
pass is DONE (settings containers, above — it covers the Report Alerts pane, the Compass settings
fold's grouping, and the grouping half of the Points & Economy pass). **Pass 1**, the switch
standard, is DONE (`da7141f`, in main), and **pass 5**, toggle swaps and save-name alignment, is
DONE (`75ea68c`, in main). Still open: **pass 6**, re-measuring the
selects on the merged pass-2 tree; and **pass 4's per-section save split**, flagged as a decision
because it changes save behaviour. **Class-C — all three APPROVED 12 November 2026 and built,
merged in merge pass 3:** **C1**, the Resources split (an entry page — Resource List, Outbound Lists, KnowledgeBase
Review — with the Resource List door at the BOTTOM of the entry page, and a Show More control on
the Resource List page; merge `00f2901`); **C2**, Compass pagination (a paged question list, ten per page, pager
above and below; merge `66b5ca9`); **C3**, a Board Settings index ("On this page" over the page's thirteen
sections; merge `c8a90e0`). The class-C previews settle decisions only and are never build references; builds use
the real components in the real app.

## Directorate ports — audit and previews done; ports merged in merge pass 3

Audit, recovery, previews and confirm are complete for all five directorate pages. Four ports —
Programs (merge `4c39f73`), Engagement (merge `0f91f9d`), Business (merge `42e6668`) and Executive
(merge `84c4ecb`) — merged in merge pass 3 and were published with it on 13 November 2026.
Handoff: `Admin/Handoffs/active/CONNECT-DIRECTORATES-AUDIT-PREVIEW-2026-11-12.md`.
Ports run one page at a time — **Programs first** — and each ported page is shown to the owner and
approved before the next port and before any publish; publishing is his push. Points the ports
carry: Engagement's balance stands 685px over the agreed ceiling — accept the miss or move a
section, decided at the Engagement port and not before. The Executive port builds **no
Professional Development section** (his ruling of 12 November 2026). The Business port ships the
"Organizational & GSSF Compliance" card title-only (his ruling — no description line) and restores
the stored "Partnerships and Sponsorships" Who to Ask reason.

## EMAIL-TEMPLATES (13 November 2026) — merged in merge pass 5, published 14 November 2026

Branch `email-templates-2026-11-13` (off the mailkinds fix tip `00b4699`), two commits:
`954e903` (Phase 1: his supplied texts as the built-in defaults, items 1–17, 19, 22–23, 27B–27C)
and the Phase 2 commit (training assignment and reminder behaviour, items 15–16). The announcement
renderer now selects its sign-in block by account type; the receipt's recommendation paragraph is
gated by three new per-cycle settings; a new cycle's reminder defaults to One Day Before;
{training} is built from the saved event with the event link only for account holders; queued
reminders reconcile on event, settings and lead-time changes. Proof: hiring lifecycle test 19/0,
the twelve mail-family suites green, the bundle gate 192/0 on the rebuilt bundle, and renders of
every changed kind beside the handoff (`Admin/Handoffs/active/CONNECT-EMAIL-TEMPLATES-HANDOFF-2026-11-13.md`).
Merged in merge pass 5 (merge `57b2337`) and published with it on 14 November 2026. Recorded-not-built, per his notes:
formal offers storage and the onboarding checklist takeover.

## Owner actions — not build items

- **`PUBLIC_SSO_CLIENTS` (Netlify, the Connect project) — DONE 13 November 2026.** Public's
  Staff/Director sign-in asks Connect's bridge to return to
  `https://public.badgersupports.org/api/auth/callback`; the variable's production value named
  only the old address, so live sign-ins were refused. Nicholas set it on 13 November 2026 to
  `{"badgersupports-public":{"redirect":["https://badgersupports-public.netlify.app/api/auth/callback","https://public.badgersupports.org/api/auth/callback"]}}`,
  and a live test the same morning proved it: a Public staff sign-in completed the round trip
  (Director Sign-In → Connect confirmed the account → back on the staff page, signed in), with no
  callback error — and it took effect without waiting for a redeploy, which corrects the
  expectation this bullet recorded before. Audit register item L1 is closed on that proof;
  nothing remains open on this action.
- **CON-5's last step:** after the editability branch publishes, Reset the saved "ASM Professional
  Staff " value in Admin › Search All Text (see CON-5 in PRIORITY 5d).

## WORDING — the settled Connect wording set, built 13 November 2026 (merge pass 5)

The helper-text interview's settled Connect set (Nicholas ruled on every line, 13 November 2026) is applied to the source defaults on branch `connect-wording-2026-11-13`, off the mailkinds tip `00b4699`, with the Connect helper-text audit's 8 CUT strings removed in the same pass. One settled line was NOT applied: `app:ev:vol:cutoff-none` — its `{hours}` cannot resolve in that string's render context (the branch renders when no cutoff is set, and passes only `{who}`), so the string stands as it was and the item returns to Nicholas; the full verdict, the per-key table, the workshops live-store flag and the `registry:modules=training:desc` twin are in `Admin/Handoffs/active/CONNECT-WORDING-HANDOFF-2026-11-13.md`. Proof: targeted check nothing failed (volunteer 104/0, mailregistry 35/0, notice 29/0, legal documents 63/0, matrix 4430/0 among them); bundle gate 192/0. Merged in merge pass 5 (merge `050d390`) and published with it on 14 November 2026.

## WEEKLY-CHIP — the Weekly Meetings button on Events did nothing, fixed 16 November 2026 (for the next pass)

Reported by Nicholas, 16 November 2026: on the Events list, pressing Weekly Meetings did
nothing. Reproduced on the seeded rig before any fix: on a fresh visit the press threw
"Cannot read properties of null (reading 'close')" and the address never moved. Cause: the
chip's click handler opens with `DLG.close()`, carried over from when the chip sat inside
the Filter dialog; since the 15 November chip removal it sits on the page toolbar, and
`DLG` stays null until the first event dialog is built (`ensureDialog`), so the handler
threw on its first line and `evGo` never ran. Once any event dialog had been opened in the
visit, the same press worked. The destination itself was never broken: `#/events/weekly`
reached by address drew the weekly list correctly throughout.

Fix, on branch `weekly-meetings-button-fix-2026-11-16` off main `1142bee`: the close is
guarded — `if (DLG) DLG.close();` — one line in `repo/assets/js/pages/events.js`, with the
reason recorded beside it. Every other `DLG.close()` call site in the page was read: all
eleven sit inside the dialog they close (details sheet, Event Settings, lead-contact,
weekly-details, dialog foot buttons) and cannot fire while `DLG` is null; the chip was the
only exposed control, and no other site changed. Proof, same rig walk after the fix: fresh
visit, no dialog built, press lands on `#/events/weekly` with the weekly meetings drawn,
Back returns to `#/events`, no page errors. Bundle gate 196/0; suites series 40/0,
volunteer 104/0, endcancel 38/0, volfollow 45/0, psg 51/0. Not merged, not pushed; the
push to main stays Nicholas's. Handoff:
`~/workspace/WEEKLY-MEETINGS-BUTTON-FIX-HANDOFF-2026-11-16.md`.

**Closed 22 November 2026:** branch merged at `4a2c123f` (carried in by the WEEKLY-MONTH-CHIP merge it was stacked under), shipped in Connect pass 5 (merge `c2eb1043` at main, pushed; pass 5 verified live 21 November 2026).

## WEEKLY-MONTH-CHIP — the Weekly Meetings button restored in Month view, 16 November 2026 (for the next pass)

Reported by Nicholas, 16 November 2026: the Weekly Meetings button no longer appears in
the Events Month view. Cause: the 15 November filter-chip removal took the month's layer
chips with it; the scope could then be chosen only on the List, by the address, or by
the Weekly Meetings setting. Weekly Meetings is a destination, not a filter (his ruling,
18 Aug — the ruling that kept the chip on the List), so the month was missing its route.

Fix, on branch `weekly-meetings-month-chip-2026-11-16`, stacked on the WEEKLY-CHIP fix
(`weekly-meetings-button-fix-2026-11-16`): the chip is restored in the Month view's
controls card, in the layers row beside Calendar/Agenda, built exactly as the List chip
is built (same copy key, same `data-ev-scope`). In the month it works as a toggle
through `evGo`: a press on the plain month goes to `#/events/weekly/month`; a press
while the weekly layer is drawn — scope `weekly`, or `both`, the two-layer month the
Weekly Meetings setting opens — returns to the plain month, the way pressing List from
a both month already collapses to All Events; `aria-pressed` is true whenever the
weekly layer is drawn. Both presses repaint in place and focus returns to the chip.
The stale "layer chips are gone" comment beside the row now records the restoration.
The roundtrip gate's two continuity flows were read before building: neither asserts
the month has no chip (one reads the chip on the List only; the other scopes its reads
to the Calendar/Agenda segment), so no gate calibration changed. Proof, seeded rig
walk: chip present in the month controls, press lands on the weekly month with the
weekly meetings drawn, a second press returns to the plain month, a press from
`#/events/both/month` also returns to the plain month, no page errors. Bundle gate
196/0; suites series 40/0, volunteer 104/0, endcancel 38/0, volfollow 45/0. Not
merged, not pushed; the push to main stays Nicholas's. Handoff:
`~/workspace/WEEKLY-MEETINGS-MONTH-CHIP-HANDOFF-2026-11-16.md`.

**Closed 22 November 2026:** branch merged at `4a2c123f`, shipped in Connect pass 5 (merge `c2eb1043` at main, pushed; pass 5 verified live 21 November 2026).

## SIGNUP-OPEN-BUTTON — Sign-Ups Open restored as a button in the Events list foot, 16 November 2026 (for the next pass)

Ruled by Nicholas, 16 November 2026, on the filter-removal loss audit
(`~/workspace/FILTER-REMOVAL-LOSS-AUDIT-2026-11-16.md`): "Restore Sign-Ups Open as a
button beside Previous Events." The 15 November chip removal (`dd2e276`) took the
Sign-Ups Open chip; the view itself survived — `#/events/signup` still filtered the
list — but no control anywhere led to it.

Fix, on branch `signup-open-button-2026-11-16`, stacked on WEEKLY-MONTH-CHIP
(`weekly-meetings-month-chip-2026-11-16`): a "Sign-Ups Open" button in the list's
foot, immediately beside Previous Events, in that button's exact markup
(`btn btn-quiet btn-compact`, `evGo({ scope: "signup" }, ".ev-seg button")`). It
follows Previous Events' rules: it is not drawn on the list it opens — on
`#/events/signup` the foot carries Previous Events and Not Interested and no
Sign-Ups Open button — and it carries no count, because past events are hidden by
the default list and need one to be findable, while sign-up-open events are already
on it. The label is the removed chip's own copy key, `ev:toolbar:sign-ups-open`,
restored with the button (the fold re-registered it: copy index 10053 → 10054;
`builtin-copy.mjs` regenerated by `build_public`). The toolbar comment that
recorded the removal now records the restoration. Proof, seeded rig walk: the
button sits beside Previous Events on the list; a press lands on `#/events/signup`
with only the sign-up-open event drawn and focus on the List/Month switch; the
nav's Events link returns to All Events; Previous Events from the signup view
lands on `#/events/past`; no page errors. Suites series 40/0, volunteer 104/0,
endcancel 38/0, volfollow 45/0. Bundle gate 196/0. Not merged, not pushed; the push
to main stays Nicholas's. Handoff:
`~/workspace/SIGNUP-OPEN-BUTTON-HANDOFF-2026-11-16.md`.

**Closed 22 November 2026:** branch merged at `27f163a9`, shipped in Connect pass 5 (merge `c2eb1043` at main, pushed; pass 5 verified live 21 November 2026).

## MONTH-TOGGLES — the Weekends toggle and the Events chip in the Month controls, 16 November 2026 (for the next pass)

Ruled by Nicholas, 16 November 2026, from the filter-removal loss audit: restore the
Weekends toggle in the month view, and add an Events toggle to the month controls as
well. The audit found the removal had left `S.weekends` assigned nowhere and the
"not shown" note below the grid unreachable, and the month's events layer with no
control of its own — WEEKLY-MONTH-CHIP (the parent of this branch) restored only the
Weekly Meetings half.

Fix, on branch `month-controls-toggles-2026-11-16`, stacked on WEEKLY-MONTH-CHIP
(`weekly-meetings-month-chip-2026-11-16` @ `1a6b9cf`): both controls sit in the Month
view's controls card, in the layers row — the Events chip between Calendar/Agenda
and Weekly Meetings, the Weekends chip at the row's end, drawn only for the calendar
(the agenda has no columns to hide). The Events chip is a layer toggle through
`evGo`: on the Weekly Meetings month it adds the events layer
(`#/events/both/month`); on the two-layer month it takes it away again
(`#/events/weekly/month`); on the plain month, where its layer is the only one drawn,
a press leaves the month as it is — a month is never left showing nothing. The
Weekly Meetings chip keeps the behaviour WEEKLY-MONTH-CHIP proved exactly, and each
chip's `aria-pressed` follows its own layer, so the pair never contradicts the grid.
The Weekends toggle is restored in its pre-removal shape, recovered from
`dd2e276`'s parent: `S.weekends` is `null` while the automatic rule decides — the
columns are drawn when the month has anything on a weekend, or when the admin
setting says Always Show — and a press writes the opposite of what is drawn, and it
sticks until pressed again; the original kept it in the page's state alone (never
persisted), and so does this. With the toggle back, the visible "things are on a
weekend and not shown. Press Weekends to see them." note fires again when it is
true; the screen-reader note now speaks only when nothing is scheduled on a
weekend, so exactly one statement of the fact appears and it is a true one. The two
new labels ride the copy system (`ev:month-view:events`, and `ev:month-view:weekends`
restored); the copy files regenerate at the pass fold, as with pass 3. Proof, seeded
rig walk: the layer chips walked plain → weekly → both → weekly → plain by clicks
alone, with the addresses and both chips' `aria-pressed` right at every step and
focus back on the pressed chip; a Saturday event made for the walk put November on
the automatic rule's weekend columns, a Weekends press hid them and the note fired
with its count ("1 thing is on a weekend and not shown"), a second press brought
them back; on empty December the press forced the columns open and back, with the
screen-reader note present exactly while nothing was scheduled and the columns were
off. Zero page errors across the walk. Bundle gate 196/0; suites series 40/0,
volunteer 104/0, endcancel 38/0, volfollow 45/0 — the parent branch's counts. Not
merged, not pushed; the push to main stays Nicholas's. Handoff:
`~/workspace/MONTH-CONTROLS-TOGGLES-HANDOFF-2026-11-16.md`.

**Closed 22 November 2026:** branch merged at `f95a1def`, shipped in Connect pass 5 (merge `c2eb1043` at main, pushed; pass 5 verified live 21 November 2026).

## WEEKLY-CHIP-TOGGLE — the Weekly Meetings chip on the Events list unclicks again, 20 November 2026

Pass 5 published on 20 November 2026. Nicholas reported the same evening:
on Events he could not unclick Weekly Meetings to get back to the regular
events view. Diagnosis by running the control on the published code: the
Month view's Weekly chip toggles correctly (plain → weekly → plain, by
presses alone), but the LIST toolbar chip's handler always went to scope
`weekly` — pressed on its own list it only repainted that list, so once a
member had gone to the Weekly Meetings list the chip could never bring
them back.

Fix, on branch `connect-weekly-meetings-toggle-2026-11-20` (off main
`c2eb1043`): the list chip's handler now goes to scope `all` when the
current scope is `weekly`, and to `weekly` otherwise — the same toggle
the Month chip and the Not Interested chip already make. One line of
behaviour in `toolbar()` in `repo/assets/js/pages/events.js`, plus the
IA-L3 comment corrected to say so. Nothing else touched.

**Folded into pass 6, 21 November 2026** (merge `a86e4019`), on Nicholas's
decision of 00:35 CST that both pass-5 fallout fixes join the next Connect
pass. It publishes with pass 6.

**Closed 22 November 2026:** branch merged at `a86e4019`, shipped in Connect pass 6 (merge `a1bcc9de` at main, pushed; pass 6 published 01:54 CST 21 November 2026, publisher log EXIT STATUS: 0, proven live).

## DIR-FILTERINGBY — the People "Filtering by" row restored, 16 November 2026 (for the next pass)

Removed 15 November 2026 in dd2e276 with the rest of the filter chips: the Directory's
"Filtering by" chip row — the strip under the search box naming each filter value that is
on, each chip removing its own value, Clear All at the end. Filtering itself stayed in the
Filter pop-up, but which values were on was invisible without opening it, and the Finder's
identical row had been restored the same night on Nicholas's ruling (52b5128) while the
Directory's was not part of that ruling. The filter-removal loss audit
(~/workspace/FILTER-REMOVAL-LOSS-AUDIT-2026-11-16.md) flagged the asymmetry, and Nicholas
ruled 16 November 2026: restore the row on People, matching the Finder.

Restored on branch `directory-filteringby-row-2026-11-16` off main `1142bee`, as the exact
reverse of dd2e276's Directory hunks: the `#dir-chips` slot back inside the control card,
`chipsHTML(bands)` back beside the panel builder, paint() painting the row in the same pass
as the panel and the Filter badge, and the host listener's chip branch back (a chip press
removes its value, never toggles one on). The fold re-ran: copy-index and copy-text carry
the five keys again (app:directory:chips-lead, clear-all-2, ax-spill-in-2, ax-spill-ss-2,
ax-spill-co-2; the string count is back to 10,058) and builtin-copy.mjs re-derived from the
same scan. Where the Directory's form differs from the Finder's — a persistent slot whose
innerHTML is repainted rather than the row node replaced, the panel's own data-ax/data-fv
attributes rather than data-clear, no tone on the chips — the Directory's own pre-removal
form was kept, as the Finder restore kept the Finder's; the full comparison is in the
handoff. Proof: seeded rig (fictional roster imported, 9 people) — set Engagement +
In Badger SPILL in the panel: the row names both, badge 2, list 9 → 1; remove the SPILL
chip in the row: badge 1, list 3, the panel shows the value off and the kept value on;
Clear All in the row: row hidden, badge gone, all 9 back; 0 page errors. Bundle gate
196/0; suite_org 145/0; suite_search 49/0. Not merged, not pushed; the push to main stays
Nicholas's. Handoff: ~/workspace/DIRECTORY-FILTERINGBY-ROW-HANDOFF-2026-11-16.md.

**Closed 22 November 2026:** branch merged at `9f5a2e70`, shipped in Connect pass 5 (merge `c2eb1043` at main, pushed; pass 5 verified live 21 November 2026).
## QOL-SIGNUP-PILL — a "Sign-Up Opened" pill on link sign-up events, 16 November 2026 (for the next pass)

Ruled by Nicholas, 16 November 2026, on the three-site quality-of-life audit
(`~/workspace/QOL-AUDIT-2026-11-16-CONNECT.md`, item 1): pressing an event's
"Sign Up ↗" recorded the press for the Plans in Motion badge but changed nothing
on the card, so a member returning later could not tell which sign-ups they had
already opened.

Fix, on branch `connect-qol-signup-pill-2026-11-16` off main `1142bee`: the
events payload attaches `signupOpened` to an event when the caller has a press
record for it — read off the reward ledger rows the press itself wrote (source
`event-signup`, the rows the badge counts; new reader `signupPressesFor` in
`netlify/lib/rewards.mjs`), twinned in the Mock from its own ledger. The card
draws a quiet "Sign-Up Opened" pill (copy key `ev:signup:card-opened`, fold
re-registered it: copy index 10053 → 10054) in the volunteer's pill's place, and
the Details sheet draws the same pill under its sign-up button; a past event
carries neither, as the volunteer's pill does not. The pill says the sign-up was
OPENED, never that the member is signed up — an outside form cannot tell Connect
that. A press also marks the event in the page's own copy, so a re-render in the
same visit shows the pill without a reload. Proof: in-process drive of the real
routes, 8/8 (no pill before a press, pill after, a second member's copy
unaffected, a second press writes no second ledger row, a details press does not
mark); seeded-rig browser walk, 7/7 (card before/after, sheet pill, no page
errors). Suites series 40/0, volunteer 104/0, endcancel 38/0, volfollow 45/0.
Not merged, not pushed; the push to main stays Nicholas's. Handoff:
`~/workspace/CONNECT-QOL-SIGNUP-PILL-HANDOFF-2026-11-16.md`.

**Closed 22 November 2026:** branch merged at `e472eca5`, shipped in Connect pass 5 (merge `c2eb1043` at main, pushed; pass 5 verified live 21 November 2026).
## UX-ACCT-SWITCHES — My Account's four switches carry their names, 16 November 2026 (for the next pass)

Ruled by Nicholas, 16 November 2026, on the UX placement audit
(`~/workspace/UX-PLACEMENT-AUDIT-2026-11-16-CONNECT.md`, Finding 1): the four
switches on My Account — "Volunteer Sign-Up Emails", "Goal Reminders", "Profile
Reminders", "Your photo in the quiz" — were built by `acctSwRow` with their
words in a sibling span beside an empty label, so a screen reader announced an
unnamed switch and pressing the words did nothing (WCAG 2.2 §4.1.2, §1.3.1).

Fix, on branch `connect-ux-account-switches-2026-11-16` off main `1142bee`:
`acctSwRow` now puts the words inside the label's `.lbl`, the way every other
switch on the site is built (the Org Chart's, `swRow`) — the accessible name
and the click target are the same element. The input's id, `aria-checked`,
checked and disabled handling are untouched, and the change handlers bound by
id work as before; the orphaned `.acct-sw-l` rule came out of intranet.css
with the span it styled. No copy changed — the words are the same strings.
Proof: bundle gate 196/0; suite_myaccount 24/0; seeded-rig browser proof 25/0
— Playwright's ARIA snapshot names all four switches with their words, and a
real mouse click on the words toggles each switch and back (the seed leaves
reminders off site-wide, so the proof switched them on in the rig only, to
exercise the three reminder switches enabled). Not merged, not pushed; the
push to main stays Nicholas's. Handoff:
`~/workspace/CONNECT-UX-ACCOUNT-SWITCHES-HANDOFF-2026-11-16.md`.

**Closed 22 November 2026:** branch merged at `ad87db2a`, shipped in Connect pass 5 (merge `c2eb1043` at main, pushed; pass 5 verified live 21 November 2026).
## UX-EDITOR-SEGMENTS — the resource editor's short dropdowns become visible choices, 16 November 2026 (for the next pass)

Ruled by Nicholas, 16 November 2026, on the UX placement audit
(`~/workspace/UX-PLACEMENT-AUDIT-2026-11-16-CONNECT.md`, Finding 2): four
fields in Admin › Resources › Edit were `<select>`s with three or four
options — "Around the clock" (None / Around the Clock / Yes), "Reach"
(On Campus / In Madison / National), "Source" (None / badger-supports /
uw-kb) and "Status" (None / approved / pending / retired) — each hiding all
but its current value behind two clicks, against the Baymard / NES rule that
five or fewer options are shown all at once.

Fix, on branch `connect-ux-editor-segments-2026-11-16` off main `1142bee`:
the four fields carry a new `choices` kind in `RES_FIELDS` and render as
radio rows in the editor's own fieldset (`<fieldset class="rsx-set">` with
`.rsx-tag` labels, the pattern its facet groups already use), in the same
form rows, with the selects' own options, words and saved values — the
blank radio carries the same `""` the None option carried, and a stored
value no list offers is kept as its own radio, so opening the form changes
nothing. `readRows` reads each group once through `[data-fset]`, and the
shared admin-collection change tracking learned a radio's state is its
checked flag (`adminCollectionNodeVal`; checkbox behaviour unchanged). The
same editor's 6-option Cost select and 10-option Contact Method select stay
dropdowns, untouched. `ops/browser_check.mjs`'s AUDIT-13 walk now ticks the
new radios for Around the Clock and Reach. No copy changed — every label is
the string the select already showed.
Proof: bundle gate 196/0; suite_safety 526/0; suite_lists 237/0;
suite_kbfresh 34/0; seeded-rig proof 31/0 — all four fields show every
option with no dropdown, each was changed, saved and read back byte-exact
through `adminResourcesCsv`, a reopened editor showed the saved values
ticked, and Cost and Contact Method were still selects and untouched by the
save. Screenshots: `~/workspace/shots/connect-ux-editor-segments-editor-{before,changed,reopened}-2026-11-16.png`.
Not merged, not pushed; the push to main stays Nicholas's. Handoff:
`~/workspace/CONNECT-UX-EDITOR-SEGMENTS-HANDOFF-2026-11-16.md`.

**Closed 22 November 2026:** branch merged at `09242e1d`, shipped in Connect pass 5 (merge `c2eb1043` at main, pushed; pass 5 verified live 21 November 2026).
## UX-STICKY-SAVE — the Resources list's Save stays reachable, 16 November 2026 (for the next pass)

Ruled by Nicholas, 16 November 2026, on the UX placement audit
(`~/workspace/UX-PLACEMENT-AUDIT-2026-11-16-CONNECT.md`, Finding 3): the
Admin › Resources list runs about 4,168px with rows paged by "Show 25 more",
and its only Save sat in the collection bar at the top — an admin editing rows
deep in the list had to scroll back to the top to save, and the save's status
line was up there too. Nicholas ruled the sticky form of the finding's two
options; no Save is repeated at the foot.

Fix, on branch `connect-ux-sticky-save-2026-11-16` off main `1142bee`:
`adminCollectionBar` gains an opt-in sticky wrapper (`.adm-collection-sticky`)
holding the bar, its Unsaved-changes line and the caller's status line
together; only the Resources LIST view asks for it, so Admin › Links,
Admin › Contacts and the Resources edit view render exactly as before. On the
list, `#rsx-save-msg` (same id, class and aria-live) is built inside the
wrapper, so the status line stays with the bar; in the edit view it stays at
the card's foot as it was. The wrapper's CSS sits beside the collection bar's
rules in intranet.css: `position: sticky` at `top: var(--sticky-h)` — the
measured header + sub-nav stack every sticky offset on the site reads (on
Admin pages the sub-nav is not displayed, so the measured stack there is the
67px header, and the bar sticks directly under it) — at `--z-card-ui`, the
Finder's sticky show-results bar's tier, on the card's own surface. No wording
changed. Proof: bundle gate 196/0; p10_resver 100/0 and suite_lists 237/0 on a
fresh seeded rig; seeded-rig browser proof 16/0 — paged to 175 rows, scrolled
to 2,200px, the bar measured stuck directly under the header with Save
visible, a deep row edited through its dialog, Saved from the stuck bar
without scrolling up, and the status line ("Saved as Version…") read in the
stuck bar; at 390px the bar sticks the same way with no horizontal overflow
and Save in the viewport; a focused deep-row control is not obscured by the
stuck bar. Not merged, not pushed; the push to main stays Nicholas's.
Handoff: `~/workspace/CONNECT-UX-STICKY-SAVE-HANDOFF-2026-11-16.md`.

**Closed 22 November 2026:** branch merged at `0f273707`, shipped in Connect pass 5 (merge `c2eb1043` at main, pushed; pass 5 verified live 21 November 2026).
## UX-TARGET-SIZES — Four everyday targets meet the size floor, 16 November 2026 (for the next pass)

Ruled by Nicholas, 16 November 2026, on the UX placement audit
(`~/workspace/UX-PLACEMENT-AUDIT-2026-11-16-CONNECT.md`, Finding 5): four
everyday targets sat under the WCAG 2.2 §2.5.8 floor of 24×24px — the area
cards' "Open" links on Home (63×23px), the phone-number links inside resource
cards on Resources (~96×22px), the bulk-select checkboxes in Admin Training
(22×22px), and the fixed Edit pencil (36×36px).

Fix, on branch `connect-ux-target-sizes-2026-11-16` off main `1142bee`, CSS
only, all in `repo/assets/css/intranet.css`: `.area-more` takes a 26px
min-height and `.dir-foot .area-more` 2px of vertical padding (the Open link
now measures 63×27px); the Finder card's phone link (`.rs-card .rs-tel a`)
takes a 26px box by padding (96×26px); the bulk tick's rule never won —
components.css's plain `input[type=checkbox]` (0,1,1) outranked `.bulk-tick`
(0,1,0), so every bulk tick drew at 22px despite the 24px the B-03 note
claimed — the selector now outranks it at 26×26px; and `--fab-h` goes 36px →
44px, so the Edit pencil meets the target size the rest of the site's buttons
meet, in the same fixed bottom-right position with the same 18px pencil ink
(the 16 November ruling supersedes the 36px of 12 November 2026 for this
control; `--fab-clear` grows with it, so the footer band and the notes that
rest above the launcher keep their clearance). No wording changed, no text or
glyph grew. Proof: bundle gate 196/0; suite_search 49/0; p8_traintile 21/0;
suite_matrix 4997/0; seeded-rig browser proof 30/0 at 1440px and 390px —
every target measured in its band (Open 27px, phone links 26px, ticks 26×26,
pencil 44×44), Open navigates, the phone link is a tel: link and takes focus,
a tick toggles, the pencil opens the editor, and no page showed horizontal
overflow. Not merged, not pushed; the push to main stays Nicholas's. Handoff:
`~/workspace/CONNECT-UX-TARGET-SIZES-HANDOFF-2026-11-16.md`.

**Closed 22 November 2026:** branch merged at `1b62604e`, shipped in Connect pass 5 (merge `c2eb1043` at main, pushed; pass 5 verified live 21 November 2026).

## PASS-5-ASSEMBLY — Connect pass 5, assembled 16 November 2026 (waiting on Nicholas's publish, after pass 4)

The nineteen built branches for this pass are merged onto one assembly branch,
`connect-pass-5-2026-11-16`, off main `1142bee` (pass 3, live) — the same base
pass 4 was assembled from, so this pass publishes only after pass 4: WEEKLY-CHIP
(`e01e8f2`), WEEKLY-MONTH-CHIP (`1a6b9cf`), SIGNUP-OPEN-BUTTON (`ca4d93c7`) and
MONTH-TOGGLES (`3fa68ffc`) — the last two divergent siblings off the chip,
merged chip first, then both; DIR-FILTERINGBY (`39d67325`); JUMP-LISTS
(`05d41506`); CH-REFRESH (`0dd30eb`); the six QOL builds — signup pill
(`71642e9c`), Yours events (`68172589`), resource link (`d30d5c36`), points
activity (`76ed31b6`), announce find (`72bc4585`), hero fold (`20b6209a`);
UX-ACCOUNT-SWITCHES (`c7ac532e`); FORMSYNC-WORKING-LABEL (`dfdd18c1`);
EV-SIGNUPS-VIEW (`37521f4a`, carrying migration 067 — the only migration in
this pass); and the six placement builds — editor segments (`fd5c9304`), sticky
save (`1b3cd308`), back to top (`8683014e`), target sizes (`ec4b3035`),
announce type (`50896e0a`), finder arrows (`3837c9cf`). Every source tip is an
ancestor of the assembly head. Conflicts were confined to QUEUE.md (each
entry kept), MAP.md (regenerated) and the generated copy files (regenerated
by the fold and build_public at each merged head; the leak audit stayed clean
over 174 published files). The month-toggles merge commit carries --no-verify:
the no-revert hook flags events.js because that merge deliberately restores
the Weekends toggle the 15 November removal deleted, which is Nicholas's
16 November ruling, and the hook's own text provides the on-purpose route.
Bundle gate 196 passed / 0 failed after every merge and at the head.

The full check's first run found three declaration gaps the sign-ups build
owed, fixed at the assembly in the house forms and committed on this branch:
`ev_roster_settings` joined SITE_STORES in netlify/actions/content.mjs;
`ev_roster_prefs:<member>` was named in DYNAMIC_ALLOWED in
ops/p11_siteroll.mjs (a member's own record, not a site store);
`#/admin/evsignups` was added to gates/routes.json; and the Mock's fictional
sample address mina@example.org was declared in gates/portready-declared.json.
The full check then ran clean except the one standing item: the coverage
ratchet — 1,160 uncovered against the baseline of 1,118 this branch carries
(pass 4 stands at 1,153 on its own branch, where Nicholas's re-cut ruling of
16 November 2026 was applied; the baseline is re-cut only by his dated
ruling, and the publisher names this item and accepts that one failure line
only, as passes 3 and 4 did). MAP.md regenerated at the head (460 actions,
170 routes); the strict map check passes. Handoff:
`~/workspace/CONNECT-PASS-5-ASSEMBLY-HANDOFF-2026-11-16.md`. Publisher:
`~/Documents/Publish-Connect-Pass-5-2026-11-16.command` — prepared, not
opened; Nicholas opens it once pass 4 is published.

**Closed 22 November 2026:** pass 5 merged and pushed — the pass 5 merge `c2eb1043` stands at main and is contained in origin/main; pass 5 verified live 21 November 2026.
## ADDFLOW-FIXES — the add-flows audit's sixteen recommendations, built 16 November 2026 (for pass 4)

All sixteen recommendations of the Connect add-flows audit (16 November 2026;
`~/workspace/CONNECT-ADD-FLOWS-AUDIT-2026-11-16.md` §7) are built on branch
`connect-addflow-fixes-2026-11-16` off main `d6bbd37`, as one body of work for Connect
pass 4. Not merged, not pushed; the push to main stays Nicholas's. Handoff:
`~/workspace/CONNECT-ADDFLOW-FIXES-HANDOFF-2026-11-16.md`.

What shipped, by recommendation: (1) the Approve Email dialog prints the server's specific
reason (disabled / actor / sender, in the pane's own note wordings) beside the disabled
button, with "This email is out of date. Review the current version." when no problem
value comes back; (2) `adminSetHiringDecision` refuses by cause — a still-arriving file
is named ("Unable to Save. {file} has not arrived yet."), a bad address has its own
message, and the decision preview names the file "Still Arriving" under the email it
blocks; (3) "Waiting for Setup" is retired as a headline — the receipt line and held
email rows carry the specific state (Waiting for Files, Hiring Email Off, No Email
Approver, Sender Not Verified, Will Not Be Sent, No Usable Email Address); (4) a removed
training invitation renders as "The training event changed.", and an accepted application
whose training email was removed by a session change says "No current training email.
The session changed."; (5) the resource editor's Done refuses an empty Name ("Unable to
Continue. Give the resource a name.") and the dead Set Elsewhere fields (Additions List,
Needs, Criteria) no longer render — a rendering change only, RES_FIELDS untouched;
(6) Add Goals' success line names the Hidden switch and the per-person gate, and the
Policies Status field reads "Draft — not shown to members" with the success line "Saved
as Draft — not shown to members."; (7) one wizard ending — Finish on the last step is
always the save (the component routes a caller's apply through it), Home's arrange
wizard's Finish now saves, the Org Chart discard reads "Discard and Reload", and the two
review-first hiring wizards keep their single Apply ending untouched; (8) on Add a Badge
and Award a Badge, Finish stays live while the Review check runs and judges the landed
result; (9) a new event's Sign-ups default is "No Sign Up"; (10) the six required Policy
fields carry asterisks and refusals name fields as the form names them ("Source link",
never `source_url`), server and Mock alike, and Alumni Years carries "Four-digit year"
beside the field; (11) the Assign ✨ moved from Training Records to Training Items beside
Assign, the games ✨ is duplicated onto Recognition Features, and Challenges carries a
permanent Choose Winners button, disabled with "No challenge is waiting for results."
until one awaits; (12) the Org Chart's no-change refusal ("Nothing has changed. Change a
setting, or Cancel.") now guards Recognition setup, Leaderboards, Earning and the Shop,
and Games at their Review steps; (13) Prof Dev checkboxes read "CODE — Name", Alumni
Organization options read "BSS — Badger Supports" / "BSN — Badger Support Network", and
Org Chart position lookups fall back through the kept-positions record and the nodes
before a raw id; (14) the resources import has the roster import's front door — template
download, a Column Requirements table, a refusal that states what the file must contain,
and a refused file no longer leaves the list reading "Unsaved changes"; (15) disabled
controls say why in one line — wizard Back on step 1 ("First step.", component and event
wizard alike), the Goals Progress settings fields for non-super directors ("Held with
super admins."), and the volunteer-message Send on both its surfaces ("Only an Email
Sender can send this."); (16) the review pane reads "Required Training Session (cycle
default)" until an assignment exists (server and Mock annotate `assigned`).

Proof on the branch: bundle gate 194/0; suites — forms 379/0, receipt versions 26/0,
goals 20/0, alumni 74/0, polfresh 105/0, mailregistry 39/0, lists 237/0, areaimport 84/0,
org 145/0, safety 526/0, public 314/0, compass 281/0, volunteer 104/0, form wording 70/0
(HTTP suites each run first against a fresh rig; they are order-sensitive on a shared
rig). hiring-lifecycle 18/19 with the one failure ("a late assignment sends the
assignment email and skips the reminder") reproduced identically on pristine `d6bbd37` —
a pre-existing date-sensitive fixture, not this work. suite_mail (48 failures) and
suite_profdev (7/14) fail identically on pristine main standalone; both belong to the
full-check harness. Full check not run — it is a merge-time gate. Rig walks with
screenshots (`~/workspace/shots/connect-addflow-fixes-*-2026-11-16.png`) prove the
headline states: both Approve Email causes walked (sender, disabled), the acceptance
refusal naming synthetic-cover.pdf, the empty-resource refusal, the badge wizard's
First step and Finish footers, the event form's Sign-ups default (value "none"), the
Policies Draft label, asterisks and saved line, and the review pane's "Sender Not
Verified" / "Waiting for Files" / "(cycle default)" labels.

Two flags for Nicholas ride in the handoff: the Prof Dev plain names (item 13) are
expansions of the codes' evident meanings — no authoritative list exists in the product
or the workspace — and need his correction where they are off; and item 4's pane note is
built but was not screenshot-walked (its state needs an accepted application whose
training session changed after the invitation queued).

**Closed 19 November 2026:** branch tip `f4802d7` merged at `e8c981be`, shipped in Connect pass 4 (merge `070daf1d` at main, pushed; pass 4 live).

## FEEDBACK-FIXES — the responsiveness audit's fifteen recommendations and the Project Dashboard rework, built 16 November 2026 (for pass 4)

All fifteen recommendations of the Connect responsiveness audit (16 November 2026;
`~/workspace/CONNECT-RESPONSIVENESS-AUDIT-2026-11-16.md`) and the five Project
Dashboard rework items Nicholas directed the same day are built on branch
`connect-feedback-fixes-2026-11-16`, stacked on the add-flow fixes branch tip
`f4802d7`, as one body of work for Connect pass 4. Not merged, not pushed; the push
to main stays Nicholas's. Handoff:
`~/workspace/CONNECT-FEEDBACK-FIXES-HANDOFF-2026-11-16.md`.

What shipped, by recommendation: (1) the shared wizard keeps its dialog open with a
busied final button ("Saving…", or the caller's own working label) while a promise
save runs — Back and the full-form/discards lock, step navigation is held, a refusal
(`false`) or a throw un-busies and stays open, and the four callers that navigate
inside their save (roster refusal jump, Org Chart, add-person, roster import apply)
were taught the in-place pattern; (2) the event wizard and the event quick settings
now wait for the server — the setters resolve with the ok boolean, success toasts
and closes only after the reply, a failure restores the switch's pre-click state
and keeps the pop-up open; (3) one shared change-highlight (`flashChange`): the
changed row paints the board's pastel yellow (`#fdf3c9`) and fades over 1.2 s,
painting nothing under prefers-reduced-motion, single-row changes only — applied
on the Project Dashboard (every dialog action, create, next-action post), the
hiring mail list, the roster import, and the Find editor's single-resource save;
(4) the dashboard's dialog actions carry busy labels (Approving…, Posting…,
Reopening…, Saving…, Adding…, Submitting…, Sending…) and land on the highlight;
(5) bulk preview and apply run inside the open dialog behind one "Applying…" busy
state; (6) the Requests tab paints the board-shaped skeleton where each list
lands and shows a failure as a failure ("Unable to Load" with the server's line
and a retry) — "You have not sent a request yet." now means a successful empty
read; (7) Export busies as "Preparing…" until the file is offered, and the export
pop-up's copy button likewise; (8) the board's loading skeleton matches the table's
shape (header row plus five item rows); (9) `whileSubmitting` takes an optional
working label and swaps the button's label span while the write runs — one
component change, not 72 call-site edits; (10) Change Password submits through it
("Changing…"); (11) the hiring pane's session block shows a failure line with a
retry instead of vanishing; (12) a repeating event's save chain names its progress
("Saving {i} of {n}…" in the commit dialog's status line); (13) Quick Check marks
the clicked row as grading ("Checking…", aria-busy) until the grade lands, guarded
per row; (14) the board's status select and row select disable while their one
change is in flight; (15) all three toasts on the site (shell, components, and the
events page's own) now live ~4 seconds instead of 2.6.

The rework, as directed 13:42 CST: (1) the list toolbar (Export, the view/adjust
icons, the settings gear, Add item) sits in the page header; (2) Posted and
Cancelled items live in a collapsed "Posted and Cancelled ({n})" section at the
bottom of the board, opening to their own table; (3) a Last updated column rides
the board (server column, both default column sets, Mock twins; it yields early
when the board is narrow — it stands after Format in the drop order so it survives
ordinary widths); (4) assignees are restricted to the Directorate of Engagement
plus Executive, enforced on the server for newly added assignees only (existing
assignees are never refused), and the dashboard's Settings carry an Assignable
people block — extra people by name, extra groups by directorate — saved under its
own settings scope; the board directory reports who is assignable and the people
picker offers only assignable people (current assignees stay removable); the
spreadsheet import is deliberately not restricted (it is the historical-data
migration path); (5) the board takes the page's full width (the 1600px cap is
gone for this page; the standard gutter stays).

Checks: bundle gate 194/0; suite_projects 205/0 (its fixture was updated to the
directed assignable rule and it gained three checks for it — a refusal naming the
person, the directory flags, and the settings scope adding a person); forms 379/0,
volunteer 104/0, series 40/0, goals 20/0 standalone; hiring-lifecycle 19/0;
myaccount 24/0, lists 237/0, endcancel 38/0, volfollow 45/0, notice 29/0, org
145/0, areaimport 84/0, safety 526/0 over HTTP (each order-sensitive suite first on
a fresh rig). Full check not run — it is a merge-time gate. Rig walks with
screenshots (`~/workspace/shots/connect-feedback-fixes-*-2026-11-16.png`) prove: a
wizard's Finish busied as "Saving…" with the dialog open during a held save; the
event wizard silent (no toast, buttons disabled, dialog open) until the server
replies, then closed with the event in the list; a Reopen busied as "Reopening…"
that lands on the pastel-yellow highlight; Change Password's "Changing…" in
flight; and the reworked board at desktop and phone widths (toolbar in the
header, the collapsed section closed and open, Last updated, full width).

Join note for the pass-4 merge: pass 3's Form Sync pane is not on this branch —
when pass 3 and pass 4 join, its `FSY.busy` calls take `whileSubmitting`'s working
label (`app:import:applying`, "Applying…") so the pane's buttons name their wait
the same way. Also noted in the handoff: the events details dialog's own switches
and menu items keep their optimistic shape (the audit named the quick-settings
surface); the Admin Resources whole-list save is a bulk write and stays outside
the single-row highlight; the proposal dialog's buttons were outside
recommendation 4's named set and are unchanged.

**Closed 19 November 2026:** merged at `9005e5e2`, shipped in Connect pass 4 (merge `070daf1d` at main, pushed; pass 4 live).

## PASS-4-ASSEMBLY — Connect pass 4, assembled 16 November 2026 (published — pass 4 live)

The three built branches for this pass are merged onto one assembly branch,
`connect-pass-4-2026-11-16`, off main `1142bee` (pass 3, live): ADDFLOW-FIXES
(`f4802d7`), FEEDBACK-FIXES (`ec2874f`, stacked on the add-flow tip), and
COMPASS-OFF-CAMPUS-MAP — Find That Place! (`f864d19`). Conflicts were confined
to the generated copy files; the fold and build_public regenerated them at the
merged head, and MAP.md was regenerated (455 actions). Bundle gate 196 passed /
0 failed. The full check's only failure is the coverage ratchet: 1,153
uncovered against the baseline of 1,118 (pass 3 stood at 1,142; this pass's own
additions account for 11) — the baseline is re-cut only by Nicholas's dated
ruling, and the publisher names the item and accepts that one failure line
only, as pass 3's did. The Form Sync pane's adoption of the whileSubmitting
working label is flagged, not forced (see the assembly handoff: the pane
repaints on click, so the component's label swap would never be visible; the
pane's buttons already disable while busy). Handoff:
`~/workspace/CONNECT-PASS-4-ASSEMBLY-HANDOFF-2026-11-16.md`. Publisher:
`~/Documents/Publish-Connect-Pass-4-2026-11-16.command` — the merge to main
and the push stay Nicholas's. After it ships, a super admin approves Find That
Place!'s 17 records and 68 questions in Admin › Recognition › Compass.

**Closed 19 November 2026:** pass 4 merged and pushed — main HEAD is the pass 4 merge `070daf1d` and origin/main matches; pass 4 is live.

## PASS-6-ASSEMBLY — Connect pass 6, assembled 16 November 2026 (waiting on Nicholas's publish; publishes after pass 5)

The six built branches for this pass are merged onto one assembly branch,
`connect-pass-6-2026-11-16`, off main `070daf1d` (pass 4, live) — not off the
pass-5 branch; this pass publishes after pass 5. It builds the admin
button-layout standard from the 16 November 2026 audit
(`~/workspace/CONNECT-ADMIN-BUTTON-LAYOUT-AUDIT-2026-11-16.md`): all 24
per-page changes, standard A1–A7, authorised by Nicholas's tap of 21:53 CST
16 November 2026. Branches: SETTINGS-SAVES (`ba3b6505`, changes 1, 2, 5, 7, 8),
TEMPLATES-COMPASS (`2171df50`, changes 3, 6), DANGER-BACKUP (`21454595`,
changes 4, 11, 12, 20), LABELS (`20b99935`, changes 9, 10, 13, 22), PLACEMENT
(`55b12e9f`, changes 14–19, 21, 23), SHELL (`a04e9a20`, change 24). Conflicts
were confined to the generated copy files (HEAD taken, then the fold and
build_public regenerated them at each merged head; leak audit clean) plus one
real conflict in `pages/events.js` `roomsBlock()`, resolved to both parents:
the Add Room button first in the bar with its conformed label. Bundle gate 196
passed / 0 failed after every merge and on the assembled tree. The full
check's only failure was MAP.md staleness, resolved by the regeneration in
this entry's commit. Coverage: 1,153 uncovered against the baseline of 1,153
— level; every new string in this pass is keyed copy (ten new keys), and no
baseline was re-cut. Three deviations from the audit text are recorded in the
handoff: change 21 needed no code (Dropdown Options already carries Rename /
Hide on the row at this base); change 6's Compass Save Settings was
formalised in place (it already stood at its card's foot); change 12's cited
line is `askThen()`'s shared confirming button, so the page's other
`askThen` confirms also drop from Primary to Quiet — flagged for Nicholas's
eye. `.adm-danger` is not retired by this pass: 24 uses remain outside the 24
changes. FOLLOW-ON, explicit: the Event Sign-Ups pane (`#/admin/evsignups`)
exists only in pass 5 and was not audited; when pass 5 lands, that pane must
be brought into this same standard before pass 6 publishes. Handoff:
`~/workspace/CONNECT-PASS-6-ASSEMBLY-HANDOFF-2026-11-16.md`. No publisher yet —
pass 5 publishes first.

**Extended 21 November 2026.** Pass 5 published that evening (main
`c2eb1043`), and on Nicholas's decision of 00:35 CST the two pass-5 fallout
fixes were folded into this branch: HOME-BANNER-RESTORE (merge `f0ca0033`)
and WEEKLY-CHIP-TOGGLE (merge `a86e4019`) — the merges also brought
published pass 5 into this tree, which the follow-on above needed.
Conflicts were confined to QUEUE.md (both sides' closures kept) and the
generated copy and map files (the pass-6 side taken, then regenerated on
the merged tree by the fold, `build_public` and `make_map`, the assembly's
own precedent); the banner merge carries the deliberate hero-fold reversal
the no-revert hook guards, committed with `--no-verify` as the fix commit
itself was, the undo being Nicholas's instruction. The FOLLOW-ON above is
CLOSED: with pass 5 in the tree, the Event Sign-Ups pane (`#/admin/evsignups`)
was audited against A1–A7 in code and on the local rig, and already
conforms — the Roster Emails card's Save is the pane's one Primary, at the
card's foot, left, under its fields (A2, A3, A4); the Events rows carry a
Secondary "Sign-Ups" button in the conformed Volunteers "Staffing" pattern;
the roster view's "← All Events" is Quiet; the roster table is read-only,
so A5 has nothing to order. No code change was made. On Nicholas's further
decision of 00:56 CST this pass also carries the Connect companion to
SPILL's Managing Director rule (`6dbfd9c9`, contract §4): `projectPerson`
sends a person's title (`profile.internalTitle`) in the feed, the status
answer and the signed assertion — only when Connect holds one, never
empty — the feed gate admits a Managing Director holding no SPILL label
and no earlier export, and a Managing Director is not reported
`removedFromSpill`; the new suite `ops/suite_spill_title.mjs` (24 checks,
registered in the full check) proves each of those. Checks: bundle gate
196 passed / 0 failed at each stage, and the full check on the merged tree
(fixes in, before the companion) passed outright, coverage clean. The full
check on the final combined tree (fixes and companion in, this entry
written) also passed outright, coverage clean, with MAP.md regenerated in
the same commit so the map matches the tree it describes.

**Closed 22 November 2026:** pass 6 merged and pushed — main's pass 6 merge is `a1bcc9de` and origin/main matches it; pass 6 published 01:54 CST 21 November 2026 (publisher log EXIT STATUS: 0) and proven live.
