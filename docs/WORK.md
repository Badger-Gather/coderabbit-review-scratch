# WORK

What to build, in order, in batches that each leave the site working.
`QUEUE.md` holds the acceptance criteria — open one item, never the file.

**No time estimates anywhere, from 14 August 2026.** His instruction: they were wildly inaccurate.
The italic durations still sitting against older items below are historical and are not to be
repeated or updated — say what a piece of work is and what it depends on instead.

---


## Own SPILL forms — local implementation, 5 November 2026

The selected CONNECT-SPILL-PAGE-DESIGN form-status integration is implemented locally on both sides. Connect
shows only its signed-in person's metadata, required/completed/optional forms and SPILL-owned next actions;
answers/uploads remain in SPILL. Explicit source year, account version, freshness, revocation and restore are
checked independently of aggregate supporter status. Verification artifacts accompany this local build; it does
not change deployed code, real accounts, mail or timers. Consumer publication must precede producer publication.

## Current queue amendment — 3 November 2026

Nicholas requested queue work only; nothing below is built by this update. **Priority one is
CONNECT-PUBLIC-DELIVERY-P1**: automatic public-site delivery, starting with team profiles; configurable completion
fields prompt for missing details without blocking publication. Public WORK item 19 is the linked first priority.
The current amendments in QUEUE.md also cover guided Add People with an individual/bulk fork and default Student
Supporter role only for SPILL-marked people with an empty role; Mail; Website Forms; Events categories; Status's
footer link, removed categories and working Edit; and CH-7's plain-language history. New items cover SPILL links/icon
animations, Authenticating wording, resource flag placement, the event settings gear, task discovery and configurable
report/member reminders. SIGNIN-ACTIVITY-DETAIL adds destination, method and useful outcome details to Sign-in
Activity, including reused-session SSO, without inventing historical facts. The STATE below records the local candidate; release observations stay in the active handoff and are not this task's live verification. Other work keeps its
relative order; PLATFORM-REVIEW stays last. No live setting, code, account, mail, timer, deployment or build is changed.

## STATE

<!-- STATE:BEGIN — twelve lines, newest first. Compress, never grow. -->
```
session14: 9 local commits on session14-2026-11-11 (c565c4f..f35f66b) in its own worktree
           off session8-20261109, nothing pushed; full check 72 steps ok, its one map
           failure closed by regenerating after the queue records; coverage ratchet
           warning unchanged (398 over 388)
built:     WIZ-3 Bulk Add Wizard over EV-11; DEF-6 image-review refusal and screen
           (EV-7's block lifted); DEF-13 Continue and the position on a training row,
           counted from a build-derived per-track index
blocked:   the first writer stopped at the check's map step (MAP.md 148 lines stale);
           SITE-1 waits on decisions D61-D68, held in no document in this tree;
           PUB-1 waits on C9, which has not landed
needs:     Nicholas merges session14-2026-11-11 once Connect's publish settles;
           CON-1, CON-2, CON-5 stay open against the live store; BLK-PAY held
limits:    Admin/Handoffs/active/CONNECT-SESSION-14-HANDOFF-2026-11-11.md holds the record
```

<!-- STATE:END -->

---

## How a batch works

**Complete, tested, reviewed, published — then the next one.** A batch that cannot be published on
its own is not a batch; it is half of two.

1. Ground the design against the code (`PREVIEW-STANDARD.md` Rule 1).
2. Build the preview, show him, get rulings.
3. Port it, transcribing from the file.
4. `node ops/check.mjs`. Before anything reaching members, `node ops/audit.mjs` and a reviewer.
5. Tell him what is in it, then he pushes.

If a batch runs past about a day of work, it was two batches.

---

## Batch 0 — permanent override keys · **do this first**

Every editable string is keyed by a hand-typed label in one flat global map. **3,894 keys**, of
which **1,281 are invisible to any page crawl** and **39 collide** — one key emitted from more than
one place, so editing one string silently rewrites another. Rebuild the markup and those keys
change; change them and every edit a director has made is orphaned. His ruling, 2026-08-14: re-key
first, as its own shipped batch.

**The plan and the export are NOT in this repository.** Checked 16 September 2026: `tools/rekey_plan.md`,
`tools/rekey_export.py` and `out/rekey/` do not exist and have never been tracked here —
`find . -iname '*rekey*'` returns nothing. `docs/ARCHITECTURE.md` §7 pointed at the same three paths
and now says so too. **The figures above are a 14 August 2026 snapshot that cannot currently be
re-derived**, and step 1 below is therefore rebuilding the export, not re-running it.

1. Export every key with its rendered string, its route and its call site — done, re-run to refresh.
2. Assign a permanent `screen:section:field` key to each. Machine-generated, sampled by hand.
   Anything the export marks low confidence gets read, not trusted.
3. Write `repo/assets/js/key-aliases.js` — old key → new key, permanent, append-only.
4. Teach `editor.js` to resolve either key **at apply time, in `applyText()`** — not in
   `normalizeData()`. Canonicalising at load also rewrites `state.base`, so the next save posts a
   digest of the old text against a key the server does not hold, and `mergeBucket` files the
   director's edit as a conflict. The plan carries the three exact edits.
5. Migrate the stored `kv:overrides` rows through the map, ordered so a half-finished migration
   still serves every override.
6. Verify: the count before equals the count after, and the thirty strings named in the plan still
   show their override on the live site.

**Nothing is deleted. The old key survives as an alias forever.** That is what makes this
reversible.

Two things the export cannot see, both stated rather than hidden: 170 call sites build their key by
concatenation at runtime, and the module JSON files hold roughly 16,000 string leaves in a separate
namespace. Neither blocks the migration; both were named in `out/rekey/summary.md`, which is
gone with the rest of the toolchain — so they are named here instead, and this paragraph is now the
only record of them.

*Sized by what makes it large, not by hours — CLAUDE.md forbids time estimates of any kind.
The export has to be rebuilt before any of this starts; the map is machine-generated but every
low-confidence row is read by hand; and the migration touches stored director edits, so it is
gated on the count-before-equals-count-after verification in step 6.*
**The Mock does not need extracting first.** Ported screens keep calling `api()`, and the Mock keeps
answering. Extracting it only becomes necessary if `app.js` is replaced wholesale, which is not the
plan.

---

## Batches 1–4 — Home

The approved reference preview already exists. The 82-hour plan attached to it is not a batch; this
is that plan cut into four.

**1 · Shell and directorate cards. — DONE 2026-08-15.** The page frame, the greeting, the six directorate cards with
ownership colour resolving type → primary contact's directorate → grey. Ships with everything else
on Home still rendering the old way underneath.
*A day if the cards port cleanly from the preview; two if the colour resolution needs a server
field that is not there.*

**2 · Coming Up and the training strip. — DONE 2026-08-14.** Coming Up reads `api("events")`
only and degrades to "Nothing is coming up." with the rest of Home unaffected; the training strip
is the one-line mantel under the hero and the "Your Training" card is gone, per D3. The next-three events rail and the training progress
strip. Coming Up reads the **existing** events action only — it must not import from
`renderEvents()` or from `event_types`, and it degrades to nothing if that action errors.
*A day. Half of it is the degrade-quietly path, which is the part that matters.*

**3 · Search, shoutouts, Instagram. — DONE 2026-08-14.** Search dims, never hides; the chips are
page links from `registry.json` `home.quicknav`, not search terms (D13). Shoutouts are sticky
notes in one column. Instagram was already last and is untouched. **Not built: the super-admin
picker dialog behind the chips, and the Coming Up pencil.** Search across the page, Shoutouts as its own card, Instagram
at the bottom. No watermark, no bookmark on Home — those were ruled out.
*Half a day to a day.*

**4 · Arrange Cards and the tour. — STATUS UNKNOWN as of 3 Sep 2026: `app.js` carries an arrange wizard (`app:arrange:wiz-*`) and `savePrefObject` exists in both halves, so re-scope against the live page before building.** Per-person card arrangement, "Show Me Around", the admin pencil
on Coming Up.
**This batch has a backend dependency:** `savePref` caps at 120 characters and a layout needs about
4 KB, so `savePrefObject` has to exist first — a small, well-understood addition in both halves.
*A day and a half, including the backend contract.*

After batch 4, delete Home's legacy renderer. **Do not leave two Home implementations standing.**

---

## Then, in this order

**Training — PORTED 2026-08-14.** D15 is applied: the ring reads what is left and shows a tick when
finished, the Caveat line reads Start here. / One to go. / {n} to go. / You did it!, the next step is
raised and carries the only filled button on the page, every step card has a ribbon and a campus
landmark in its directorate's hue, and the word "complete" is gone from member copy across the
renderers, both halves of the wire, and the module JSON chrome. T0's guard had a real hole and it is
closed — see the run log. **Left: the annual-reset and compliance views, and quick checks/job aids
beyond what already existed.**

*(original plan, kept for the two batches not done)* — the reference preview covers it. Same four-batch shape: hub and module cards ·
progress and completion states · quick checks and job aids · annual reset and compliance view.

**Batch T0 first, and it is not optional.** He ruled 2026-08-14 that the client-side repair moves to
the server: derive the module addresses into the function bundle at build time, the same way the
gated-module list already is, so the server enforces its own rule instead of trusting a browser to
fill in a field. Read the write path before deciding which fields may be refilled — `title` is safe
because a blank is never stored, `note` is not, because a blank note IS stored and refilling it
would undo a director's deletion. Derive that from the writer, never from taste.
*T0: a day, both halves. Then four batches, four to six days.*

**Events conformance** — the 29 open items bringing the live events page back to the prototype he
approved. Deferred behind Home by his ruling, not written off. Re-scope them against the current
page before starting: some will already be true.
*Two to three days once re-scoped; the estimate of 33.5 hours predates the sign-in work.*

**Admin** — 21 panes (Permissions deleted 14 Aug), roughly 5,260 lines, one id-string dispatcher, and **as of 14 Aug 2026 a
design round is delivered and waiting on his rulings**: `out/Admin-Design-Round-20260814.html`,
three shells (drawers · rail · one field) x two surfaces (plain · paper) x two tiers, with the
roster and announcements panes worked on one shared pane shape. Beside it,
`out/Admin-Fragmented-Controls-20260814.md` — the table the original plan asked for and never got:
eleven jobs reachable from two places, sixteen settings with no home, four super-only panes whose
restriction is interface-only, and seven controls that moved without a signpost.
**Design before building.**

**Seven rulings of 14 August. The first four settle the design; the last three settle process.**

**SHELL B — the rail is the navigation, and there is no landing page.** `#/admin` opens on the
first pane of the current group. This **overturns** his own ruling that *"the five-drawer landing
is the one place a director browses panes"* — recorded as overturned, quoted before it was, not
forgotten. **Its cost is a hard dependency:** `gates/editable.mjs` `ADMIN_ROUTES`,
`gates/spacing.mjs`, `gates/ux3.mjs`, `gates/rules.mjs`, `gates/titlecase.mjs` and
`gates/integrity.mjs` all carry hand-written lists that start with `#/admin`. **Repoint all six at
`gates/routes.json` in the shell batch** — one line each, at the `const` that holds the
hand-written list. Two riders: `editing.mjs` asserts a fixed check count, and `ux3.mjs` also needs
the five pseudo-states. Skipping it leaves six gates green against a route that paints nothing.
*Corrected 16 September 2026 (CONT-17a): this item used to say "the exact one-line edits are
already in `gates/README.md`". There is no `gates/README.md` — `ls gates/README.md` fails and
`gates/` holds no README — so the instructions this item deferred to do not exist, and a session
picking it up would have gone looking for them.*

**BADGES — People and Training only.** People counts accounts whose starting password nobody has
signed in with (`mustChange` on the roster row). Training counts people past a due date. **Events
and Content carry no badge at all.** Nothing is badged unless somebody is late on it.

**COLOUR — Admin keeps its ten pane tones**, as a **named exception** to *"colour means ownership,
never category."* The tones are `--tile-*-edge` / `--tile-*-tint` in `intranet.css`; the preview
links that file rather than copying them. Do not grey Admin out in the port.

**COMING UP AND SHOUTOUTS — a signpost for Coming Up, a real pane for Shoutouts.** Coming Up is
edited in place by the right person and needs only a sign in Admin saying so. Shoutouts is
different and it is the actual work: **today a director cannot remove a bad shoutout anywhere** —
`deleteShoutout` is gated `(mine || isSuper())`. It needs the server as well as the screen.

**PAPER, not plain.** The dotted rules go on Admin — group edges, the line between rows, the rule
above the destinations. Only treatments `tokens.css` already declares (`--dot-line`,
`--dot-line-strong`), so it costs nothing. **No page watermark and no corner bookmark on any admin
screen** — both were built for a screen with no owner.

**ROWS EVERYWHERE. The table is gone for good**, desktop included. `table.admin` retires with the
port. There is no table component in the design system and there will not be one; the row carries
the same 13 fields `adminRoster` returns.

**THE ONE PANE SHAPE, settled and applying to all nineteen:** crumb · one `h1` · the scope line ·
**one** page-level action on the title row · a filter row of at most two chips · a row list · a
quick slider and a round pencil per row · a dotted rule then the destinations that are not filters
· a pop-up editor, one row per field, with a find-a-setting box above it.

**PERMISSIONS IS DELETED. 22 panes become 21.** His words: *"Remove the page, I don't need a count
of how many super admins there are, or members or directors."* The role `<select>` already exists on
each person's own page. **`#/admin/permissions` must redirect to `#/admin/people`** or every
existing link into it 404s. **A Role filter appears on the People list** — Every role / Super
admins / Directors / Members, derived from `r.tier` which is already on the roster row. That is the
only thing the deleted pane did that nothing else did.

**THE FOUR SUPER-ONLY PANES STAY SUPER-ONLY** — Import, Contacts, Files, Events file. **Record this
as deliberate**, because three are interface-only (the server tier is `admin`) and Add Person is
unrestricted while posting the identical `adminImportPeople` action. Somebody will "fix" that
otherwise. **Import changed on 25 Oct 2026 (ADMIN-A2):** directors could already import several people from
the card on Add an Account. His ruling of 24 Oct removed that card and lost no capability, so Import Several
now shows to directors. Fix Stored Formats for Everyone stays super only, and so do the other three. Put to
him to confirm.

**STRIKE EVERY SENTENCE UNDER A CONTROL IN ADMIN**, then report the handful where the label alone
does not carry the meaning. Five titles were rewritten rather than explained, and the rewrites are
in the preview: Files and restore points → **Restore points and downloads** · Update roster format →
**Tidy the roster** · Links → **Link addresses** · Events file → **Events spreadsheet** · Start of
year → **Start-of-year checklist**.

**SPLIT THE BUNDLE, SECRECY INCLUDED.** He took the strongest of three options: admin strings are
served from the function's response, not from the static files.

> **ASKED AGAIN AND CONFIRMED, late 14 August 2026. It goes FIRST, before the screens.** The
> question was put a second time in plain words, with the cost of each order written into the
> option — going after the screens means reopening all 21 panes for the same change. He first
> answered "after", then came straight back with *"Actually I want it before the screens."*
> **His original ruling stands and is now confirmed twice.** Recorded here so nobody re-opens
> it a third time: the answer is before.

**The largest single item in the port, and it belongs in the shell batch, before the panes are
built on the old arrangement.**

The change itself is unchanged: it is a **New capability**, not a Refactor. *Read the edit layer before designing it* — admin strings carry `data-edit` keys
whose overrides live in `kv:overrides`, and `editor.js` attaches purely by attribute after every
paint, so a string that arrives later must be in the DOM before `rescanEditor()` runs or it stops
being editable. Classify it **New capability**, not Refactor.

**Two component defects the round found, both to fix in the port:** `.sw` is defined twice and
`intranet.css:5432-5433` wins, so **the quick slider has been a plain checkbox on every page** —
delete the legacy pair. And `.btn-pencil` is `position:absolute` written for a card, so on a list
row with no positioned ancestor every pencil stacks in the page corner — the row must be the
containing block. Also under the 14px floor: `.count-badge` at 12.5px and `.state` at 13.4px.

**THE CONTRAST DEFECT — fix it in the port, he spotted it.** `intranet.css:3206` sets
`.adm-rail-item.is-active{color:var(--red)}` and `:3203` sets
`.adm-rail-item .adm-rail-icon{color:var(--red)}`. Put a pane tone behind either and it is red on
a dark ground. **Measured across all nine tones: red against them runs 1.00:1 to 1.38:1** — the
Training blue is literally 1.00, the same colour twice. White against the same nine runs 5.93:1 to
9.69:1. **Delete those two declarations; do not out-specify them.** The count badge on a selected
item goes to charcoal for the same reason. The preview now asserts every selected section clears
4.5:1 for both text and icon.

**WIZARDS FOR EVERY RELEVANT AND COMPLICATED ADMIN FUNCTION.** His instruction, 14 August, and it
moves the wizard work INTO the Admin port instead of after it. Built on `components.js`'s existing
`wizard()` primitive — **do not write a fifth independent step implementation**; extracting one
primitive was already the plan. Each carries: one question per step · a progress bar · Back ·
per-step validation that refuses to advance and says why **on that step** · a review step ·
confirmation · errors reading failed-action-then-recovery · **every field the full form has** ·
and **"Use the full form", keeping what was entered.** Two are built and clickable in the preview,
Add a person and Post an announcement, and the probe asserts the refusal and the carry-over.
The functions that qualify: **Add a person · Import a roster · Add training · Assign training ·
Post an announcement · Add an event · Add events in bulk · Events spreadsheet · Resources ·
Contact directory · Link addresses · Restore points and rollback · Tidy the roster ·
Start-of-year checklist.** Anything with more than about four fields, or a step that cannot be
undone, gets one.

**Three process rulings of 14 August:**
1. **Announcements are a NAMED EXCEPTION to "Hidden, never deleted."** The word stays Remove and
   the record is still deleted, because there is no hidden store for announcements. Do not re-open, and do not "fix" it in a later pass.
2. **The one-bundle question is decided inside this round, not after it.** `ops/build_public.mjs`
   copies one `index.html` and one `assets/` tree for every tier, so 54 `api("admin…")` names and
   every pane title is readable signed out. Splitting it after the panes are rebuilt costs far more,
   and it changes where admin strings live — which the pane shape has to know.
3. **Two checks land before the port starts:** `route_manifest` (routes.json complete against
   `ADMIN_PANES`) and `honest_registry` (H1–H5 read `gates/registry.mjs`, not `checks.json`).
   The fork-bomb fix stays on the list, unscheduled. Batch it by what an administrator actually
does, not by what tables exist: shell and navigation · account management · permissions · training
administration · content management · start of year. Define one pane shape (list · form · save ·
export) once and port panes onto it.
*Six batches. Two days of design first; then a day or two each.*

**Wizards** — four independent step implementations sharing no code: the first-run tour, the
training track module, start-of-year, roster import. Extract one primitive from the strongest of
them rather than writing a fifth. It must carry: a progress rail · Back and Next · per-step
validation that refuses to advance and says why on that step · save and resume · a review step ·
confirmation · errors reading failed-action-then-recovery · every field the full form has, so
nobody is forced back to the form to finish · "Use the full form", keeping what was entered.
Then convert the four, one per batch.
*One batch to build it, four to convert. Three to four days total.*

---

## ADMIN-A1 — every Admin destination, mapped (25 Oct 2026)

**Built since, 31 Oct 2026.** ADMIN-A3, ADMIN-A4 and the five ADMIN-A6 batches carried out the decisions below, and the volmail, Training Records, Recognition, Content and Backup rows now describe the screens as they were on 25 Oct. What changed is in each item's Built note in `QUEUE.md`. The tables stay as the record of what was decided.

The dated work record ADMIN-A1 asks for. **This section does not move or change anything; it is a map.** Each
destination has a decision, and the decision names the queue item that carries it out. Measured from `9df9cd3`:
the registry in `adminPanesBuild()` (`app.js` ~52892), the dispatch block (53795–53862), and the visible text of
each pane read from its source. His §2 decisions of 24 Oct are settled and are not asked again.

**What was counted.** There are **47 destinations** in six groups, in rail order: People 9, Training 6,
Recognition 6, Events 11, Content 8 and Maintenance 7. One of them, Individual Account, is hidden from the menu.
Server actions: **174, re-measured.** The 169 in `netlify/actions/*.mjs` are 98 admin, 70 super and 1 area. The
router `netlify/functions/api.mjs` defines five more of its own: `adminEdits` and `adminEditsCsv` (admin), and
`adminSetEditLogDefaults`, `adminSigninsIps` and `adminConcernUsage` (super). That makes **admin 100, super 73
and area 1**. All but three are reached from a screen; the three are named below.

**How to read the tables**
- **Who:** D means a director and above (admin tier). S means super admin only, so the pane is dropped from a
  director's menu and its address sends them to `#/admin`.
- **Flags:** T means tucked under More Tools, closed by default. W means it has a step-by-step ✨ wizard. H means it
  is not in the menu.
- **Address:** `#/admin/<id>` unless one is named.
- **Tiers:** [a] admin, [s] super, [u] any signed-in member.
- **What says the purpose before you open it:** the title only, everywhere. The menus show titles. Find in Admin
  matches the title, the nav label and the note, but shows only the nav label, in its first eight hits.
- **Server scope does not change** for any row. Hiding a control is presentation, not access control.

### People

| Destination | Who | On entry, then the main action | Secondary tasks and dialogs; how it saves | Empty · error | Related | Decision → owner | Server actions |
|---|---|---|---|---|---|---|---|
| `people` People | D | The roster, grouped by term, directorate or role level, under a toolbar with Export Roster CSV. Main: open one person. | Selection actions: Reset Password, Suspend, Reactivate, Copy, Clear Selection. Each saves at once. | "No One on the Roster. Add a person from Admin." · "Unable to Download the Roster." | Individual Account, Add an Account, Import Roster, Pending Invites | **Refine → A6.** Search and choosing a person come first. The file actions conflict with AM7-18 (below). | adminRoster, adminRosterExport, adminPerson, adminSavePerson, adminResetPassword, adminSetActive, adminTrainingMatrix, adminAssignTraining [a] |
| `import` Import Roster · Import | S T | Choose a completed file, under two folds: Column Requirements, and Fix Stored Formats for Everyone. Main: Review File, then Apply Changes. | Download the Template, Download the Current Roster, Check Again, Select All, Clear All. Nothing saves before Apply. A welcome email waits for a super admin to review it. | "No Changes Detected." · "No file chosen yet." | Add an Account, Start of Year, Email | **Refine → A2, done 25 Oct:** Import Several, open to directors, with a note. Its **note is empty**, so Find in Admin can match only its two labels. | adminImportPeople [a], adminTidyRoster [s], adminRosterExport [a] |
| `addperson` Add an Account · Add Person | D | The one-person form. On the same page is the "Add From a File or Paste" card (`importBlockHtml("apimp")`, 63330). Main: Review (`ap-go`, 63299), which shows the importer's dry run, then Add. | Additional Details is a fold. An existing account is sent to its record. It saves through `adminImportPeople`: one row, dry run, then apply. | "No Existing Account. A new account will be created." | Import Roster, Individual Account, Pending Invites | **Refine → A2, done 25 Oct:** Add One Person, no paste area, a creation-only note. Was: One Person first, with no paste area mounted. The **note "Add or Update Accounts" (52941) contradicts the creation-only ruling of 3 Aug 2026 (53827).** | adminPerson, adminChoices, adminFieldValues, adminImportPeople [a] |
| `person` Individual Account | D H | One person's record: Account Details, Password, Sign In Information, Permissions, Training. Main: Save. | View Profile; Reset Password; Suspend or Reactivate; Mark or Unmark Test Account; Make or Remove SPILL Admin; Add or Remove Alias; Merge Accounts (a fold); Save Permissions; Excuse, Assign, Mark Done or Not Done; Use Role Default. | "No Additional Sign-In Addresses." | People, Training Records, Goals Progress | **Refine → A6.** Suspend (59764) and SPILL Admin (59772) sit under Password. Merge is in `details.op-merge` (59872). | adminPerson, adminSavePerson, adminResetPassword, adminSetActive, adminChoices, adminFieldValues, adminAssignTraining, adminMarkTraining [a]; adminSetTest, adminSetSpillAdmin, adminAddAlias, adminRemoveAlias, adminMergePeople, adminSetTier, adminSetGrants [s] |
| `invites` Pending Invites | D | Invitations, filed as Email to Review, Waiting for Them, Held for a Super Admin, Finished, Cancelled or Expired, under Still Open and Finished. | A super admin also sees the invitation settings and wording. Sending keeps the director's own press. | the counts read 0 | Add an Account, Email | **Keep.** Invitations stay apart from welcome and volunteer mail. A6 reviews its labels only. | adminInvites [a], adminInviteSettings, adminInviteWords [s] |
| `orgchart` Org Chart | S T | Each directorate's director, the reporting exceptions, and the chart's boxes. | It saves through the org editor. | — | People | **Keep → A6**, reviewed without a rewrite for its own sake. | orgChart [u], adminOrgSave [s] |
| `mail` Email | S | Welcome emails and announcements, filed as Still to Send, To Review or Waiting to Send. | The mail log. Each send is reviewed. | the counts read 0 | Pending Invites, Email Opens, Volunteer Email | **Refine → A6** (People): it stays findable under its approval rule. Sender health belongs with A3's Email Setup and Delivery. | adminMail, adminMailLog [s] |
| `opens` Email Opens | S T | How often each kind of email is opened, and when each was sent. Read only. | — | — | Email | **Keep.** It is rule 5's boundary: a type, a send, a code and a time, never a person. | adminEmailOpens [s] |
| `webforms` Website Forms | D | Submissions (Form, Show, Status, Note). "Who May Do What on the Website" is on the same screen, and both load on entry. | Download a File, Open, Save. | "No answers match." · "Nothing has come in from the website's forms yet." · "Unable to Save. Try Again." | Email | **Refine → A6.** Separate reviewing submissions from setting the website's permissions, so the permissions load only when opened. | adminPublicSubmissions, adminPublicSitePermissions, adminSetPublicSubmission [a]; adminSetPublicSitePermissions [s] |
| `choices` Dropdown Options · Dropdowns | D T | The answers each list on a person's record offers. | Add Choice, Rename, Show or Hide, Add to List, and Other Answers on Records. Save or Cancel. | "No lists to change." · "No choices yet." | Individual Account | **Keep → A6**, reviewed only. | adminChoices [a] |

### Training

| Destination | Who | On entry, then the main action | Secondary tasks and dialogs; how it saves | Empty · error | Related | Decision → owner | Server actions |
|---|---|---|---|---|---|---|---|
| `training` Training Items · Items | D W | Training items in order. Main: add or edit an item, then assign it. | The ✨ guided add. Labels: Name, Short Name, Description, Link, Owned By, Due Date, Category. "Requirement Added. Team Members Notified." | — | Training Records, Training Pages | **Keep.** It is already one job with a wizard, and requirements stay apart from listing visibility. | adminTrainingMatrix, adminAssignTraining, adminAddRequirement, adminSaveTrainingPlan [a] |
| `trainingrecords` Training Records · Records | D | Who is up to date and who is behind, by training, name, directorate and status. Main: assign, to Everyone or only the directorates and roles chosen. | "Assignments saved." **Download History links to `#/admin/backup` (54805), which is super only, although `adminTrainingCsv` is admin tier**, so a director meets a dead end. | "No active members. Import the roster from Admin." | Training Items, Restore Points | **Refine → A6. Defect:** link the export to a place the reader can open. Reproduce a director's view first, and widen no access. | adminTrainingMatrix, adminSaveTrainingPlan [a] |
| `trainingpages` Training Pages · Pages | S T | Which trainings members see listed: Shown or Hidden (54956). | Each change saves at once ("Hidden."). | "Unable to Save. Try again." | Training Items | **Keep.** This is the listing control that the rule keeps apart from required training. | trainingPlan [u] |
| `goalprogress` Goals Progress · Goal Progress | D | Everyone: Find a Person, Directorate, Sort. Main: Add Update or Save Update. | Edit or remove a goal. Show Fewer, Close, Cancel, Add Goals. A super admin shows goals to members or hides them. "Goal marked complete. It moved to Past Goals." | "No one matches." · "Unable to Save. Write an update or move the progress bar." | Add Goals, Individual Account | **Refine → GOALS-PROGRESS-WITH-GOALS.** It opens on people with current goals. | adminGoalsProgress, adminGoalsFor, adminEditGoal, adminRemoveGoal [a], adminSetGoalsSettings [s], saveGoalUpdate [u] |
| `goals` Add Goals | D W | Pick People, then fill in Person, Goal, Deadline, Information, Colour and Icon. Main: Add 1 Goal, or Add Goals. | Paste from a Sheet (Paste Rows); Download Template; "Add goals with a few questions". | — | Goals Progress | **Keep.** Setting goals stays apart from following them, and current goals stay apart from past ones. | adminGoalsProgress, adminAddGoals [a] |

### Recognition

The six are one screen. `adminRewards` sets `RW_SECTION` and draws every block, and `rwaShowSection()` hides the
other five's blocks (`data-rw-sec`). `rwaPaint` (56852) builds them all, and `rcaLoad` (56140) runs on every
section.

| Destination | Who | On entry, then the main action | Secondary tasks and dialogs; how it saves | Empty · error | Related | Decision → owner | Server actions |
|---|---|---|---|---|---|---|---|
| `rewards` Features | D | Basic, Everything or Off, then each feature's switch and amounts. Main: Save Amounts. A director sees it read only. | "Set up Recognition step by step". **A switch saves at once and repaints, while the amounts wait for Save Amounts.** | "Unable to Save. Try Again." | the other five | **Refine → A6.** Reproduce whether a switch's repaint loses an unsaved amount. | adminRewardSettings [a], adminSetRewardFeatures, adminSetRewardSettings [s] |
| `rwpoints` Points & Economy | D T | Shop Prices and Coins: coins earned, how prices move, repetition, item prices, Four Example Players. Main: Save Shop and Coins. | Training Finished Earlier (Award Earlier Training). Rewards the Old Limits Stopped (Pay Back Stopped Rewards). Award points by hand. **Four jobs on one screen.** | "Nothing is waiting to be paid back." | Features, History | **Refine → A6**, one task per job. | adminSetQuizShop, adminRewardsBackfill, adminRewardsBackpay, adminAwardPoints [s] |
| `rwbadges` Badges & Styles | D T | Badge definitions, images, bulk creation, awards and the leaderboard title. | Badge criteria is a fold. Save Title. **Overlapping launchers:** `rcaAwardBadge` (56729, `#rca-award-b`) and `rwzAwardBadge` (57677, "Award a badge step by step"), and also `rcaBadgeWizard` (56471) and `rcaBadgeTable` (56618). | — | Challenges | **Refine → A6**, one creation route per operation. | adminBadges [a], adminSaveBadges, adminAwardBadge [s] |
| `rwchallenges` Challenges | D | Scheduled challenges, who joined, and choosing winners. | It saves per challenge. | — | Badges & Styles | **Refine → A6**, with the shared paint split as in the note above. | adminChallenges [a], adminSaveChallenge, adminResolveChallenge [s] |
| `rwcompass` Badger Compass | S T | Questions, Location Records, and the round question by question, with folds for Settings and for Question and Answer. Main: Save Settings. | Approve, Hide, Back to Draft, Back to Unverified, Select All Shown, Clear Selection. | — | Features | **Keep → A6**, aggregate-only evidence kept exact. | adminCompass, adminCompassReview, adminCompassReviewBulk, adminCompassSave, adminSetRewardSettings, adminSetRewardFeatures [s], adminRewardSettings [a] |
| `rwhistory` History | D T | One Member's Rewards (an email, then Show), with a Correction. Below it, Recent Recognition Changes. | Save Correction. | "No rewards yet." · "No recognition changes recorded yet." | Change History | **Keep.** The "twelve reads" finding was **already fixed in PLAT-C4 `9df9cd3`**: `rwaHistPaint` (58213) makes one `adminEdits` call with `whats`. | adminRewardsFor, adminEdits [a], adminRewardAdjust [s], directory [u] |

### Events

All eleven go through `adminEventsScreen(p, card)` to `adminScreen(card)` in `pages/events.js` (6241). It draws one
card and nothing else.

| Destination (card) | Who | On entry, then the main action | Secondary tasks and dialogs; how it saves | Empty · error | Related | Decision → owner | Server actions |
|---|---|---|---|---|---|---|---|
| `events` Events (`events`) | D | Coming Up and Past Events (`allEventsTable`, 6269). One emphasised action per row, with ⋯ for the rest. Main: Add an Event, through the guided steps or the full form. | Edit. Choose a Starting Point; The Schedule; Roles and Times; Instructions, Contact, Deadlines and Reminders; Preview the Confirmation Email. "Event created." | "No upcoming events." · "Unable to Continue. Give the event a name." and five more | Volunteers, Event Setup | **Refine → A4 (Manage Events).** Staffing and messages stay in context. | the 16 event-editor actions in `events.mjs` [a], reached inside the screen |
| `eventweekly` Weekly Meetings (`weekly`) | D | Which team meets when and where, and who leads it. Main: Create, or Save. | Lead Contact, Edit, Close. | "No weekly meetings yet." · "Unable to Save. Say where it meets." | Events | **Refine → A4.** It stays distinct from dated events. | as above |
| `eventtypes` Event Types (`types`) | D T | Every type with its colour, every row editable. Main: Create and Use It. | Hide, Show Again, Delete. | — | Event Roles | **Refine → A4 (Event Setup).** Show a summary with an explicit Edit. | as above |
| `eventroles` Event Roles (`roles`) | D T | The specialty jobs, every row editable. Main: Create and Use It. | Hide, Show Again, Delete. | — | Signup Presets | **Refine → A4**, as above. | as above |
| `eventrooms` Event Rooms (`rooms`) | D T | The saved rooms. | Delete. | "No Saved Rooms" | Events | **Refine → A4**, as above. | as above |
| `eventsfile` Bulk Add (`bulk`) | S T | Download the Workbook, fill it in, Upload, Check the Rows. Main: Import. | A Download a CSV Instead fallback; Skip to Upload; Restore an earlier import. Nothing saves before Import. | "No Changes Detected." · "Unable to import. Nothing was changed." | Start of Year | **Keep → A4.** It is already guided, with a preview and Restore. A4 only places it. | adminImportEvents [s] and the event versions |
| `eventsettings` Event Settings (`settings`) | S T | What a member will see: card size, highlights, drawings and the month. | Reset, Choose Drawing. Each change saves at once. | "Unable to Download the Calendar File." | Events | **Refine → A4 (Event Setup).** | as above |
| `volsignups` Volunteer Sign-Ups (`vol`) | D | The events taking their own sign-ups, with Past Events folded. Main: Staffing, which opens `volStaffBlock`. | — | "No upcoming event takes its own sign-ups. …" · "Unable to Load. Reload the page." | Volunteer Records, Volunteer Email | **Refine → A4 (Volunteers).** Signing up stays apart from taking part. | adminVolEvents, adminVolState, adminVolSave, adminVolRemove [a] (through `volAdminCall`) |
| `volpresets` Signup Presets (`volpresets`) | D T | Ready-made roles and times. Main: Save Preset. | Edit, Duplicate, Restore, Retire, Close Without Saving. | "Unable to Load. Reload the page." | Event Roles | **Refine → A4.** A preset's relative shifts stay distinct from reusable roles. | adminVolPresetSave [a] |
| `volrecords` Volunteer Records (`volrecords`) | D T | Sign-Ups, and entries Added by Hand. Main: Save Entry. | Add an Entry, Correct the Entry, Take Off (danger). | "No sign-ups in these dates." · "No entries added by hand." | Volunteer Sign-Ups | **Refine → A4.** Recorded participation stays apart from sign-ups. | adminVolCredit [a] |
| `volmail` Volunteer Email (`volmail`) | S T | **Settings come first:** Settings, The Email Sender, The Backup Workbook, Volunteer Emails, What the Emails Say. | Don't Send (danger), Try Again, Edit, View. | "No emails yet." · "Unable to Prepare the Test. Try Again." | Email, Volunteer Sign-Ups | **Refine → A3.** Message Volunteers becomes the guided main action, and the sender and backup move to Email Setup and Delivery. | adminVolMessage, adminVolMailSet [a], adminVolSettings [s] |

### Content

| Destination | Who | On entry, then the main action | Secondary tasks and dialogs; how it saves | Empty · error | Related | Decision → owner | Server actions |
|---|---|---|---|---|---|---|---|
| `announce` Announcements & Newsletters | D | **Three things stacked:** the composer (60086), the posted list, and the newsletter import `#nl-admin` (60141). Main: Publish. | Page Banner or Pop-Up, Edit, Remove, Resume or Pause Import. A post publishes; no email is sent. | "No Announcements Yet." · "No Newsletters Imported Yet." | Email | **Refine → A6.** Each becomes a focused task, and publishing stays apart from emailing. | adminPostAnnouncement, adminEditAnnouncement, adminDeleteAnnouncement, adminNewsletterImport, adminHideNewsletter [a], adminSetNewsletterImport [s] |
| `links` Link Addresses | D T | The link registry: Label, Short Name, Address, Owner. Main: Save Link Registry. | Add a Link, Move Up or Down, Hide, Remove. | "No Links Assigned. …" | Resources | **Keep.** It is lazy, paged and folded, as A6 requires. Its **note is empty**. | adminSaveLinks [a], plus the shared list editor |
| `contacts` People Finder · Contacts | S T | Needs, with keywords, most specific first. Main: Save the List. | Add a Need; Colour Band, Area Page, Link, Role Name, Display Name. | "No Needs Listed." | Resources | **Keep.** It is lazy and keeps its edit keys. | directory [u], adminSaveContacts [a] |
| `resuse` Resource Use · Use | D T | Which resources are opened and what is searched for, over a time period. Main: View Details. | Refresh, Download the Records, Start Over. Read only. | "Nothing has been recorded in this period." · "Unable to Load." | Concerns Tracker | **Keep.** It is rule 5's written carve-out, and it never joins a general analytics view. | adminResourceUsage, adminResourceUsageCsv [a] |
| `resources` Resources | D | **The CSV comes first (66030), before editing one resource (66051); a facet can be set only through the CSV (66146–66152).** | Add a Resource, Apply Changes, Restore Version, Save Changes, Download the CSV. A Change Summary fold. The Badger SPILL and Public Website list searches. | "No Versions Yet. …" · "Unable to Load the Badger SPILL Resource List. Try Again." | Resource Suggestions, Link Addresses | **Refine → A6.** Searching, editing and adding come first, with bulk work and history second, and a facet editable without a CSV. | adminSaveResources, adminResourcesCsv, adminImportResources, resourceVersions, adminRollbackResources, adminSpillPublication, adminSaveSpillPublication, adminPublicPublication, adminSavePublicPublication [a] |
| `suggestions` Resource Suggestions · Suggestions | D | **Copy for Claude leads (70364).** | Mark Done, Dismiss, Reopen. Each saves at once. | "No open suggestions." · "No longer in the library." | Resources | **Refine → A6.** Copy for Claude becomes secondary, and each suggestion links to its editor and back. | adminSuggestions, adminSetSuggestion [a] |
| `wallnotes` Wall of Support · Wall of Support | D | **Show list leads.** | Approve, Reject, Hide. Each saves at once. | "No notes waiting." · "No approved notes." · "No rejected notes." | Resources | Built 2 Nov 2026 (PUBLIC-WALL-OF-SUPPORT). | |
| `notice` Privacy Notice and Terms · Notice | D T | **Four cards (68894, 68909, 68915, 68919):** Privacy, Terms of Use, Accessibility Statement, and agreement status. Main: Publish Version. | Download Agreement Status, Download Wording, Choose Completed File, Review File, Apply, Change Classification. "Confirm whether this change is material before applying it." | — | — | **Refine → A6.** Agreement status, and policy wording with its history, each become a task. Save stays apart from import and apply. | adminNoticeStatus, adminNoticeCsv, adminNoticeDocCsv, adminNoticeDocImport, adminNoticeVersions, adminNoticeVersion [a], adminAdoptShippedNotice [s] |
| `textsearch` Search All Text | S T | Find words on any page and open them to edit. | Client only (`edit-search.js`). Never writes. | — | every editor | **Keep.** It is lazy and opens the matching editor. | none |

### Maintenance

| Destination | Who | On entry, then the main action | Secondary tasks and dialogs; how it saves | Empty · error | Related | Decision → owner | Server actions |
|---|---|---|---|---|---|---|---|
| `signin` Sign-In Activity · Sign-ins | D | Sign-ins, newest first, and refused attempts since the last review. Main: Mark as Read. | Newer or Older. Show Network Addresses is behind a password check, for super admins. Marked as read is a saved preference. | "No Sign-In Activity Yet." · "Unable to Verify Password." | People | **Keep.** It is a read-only destination with one job. | adminSignins [a], adminSigninsIps [s], savePref [u] |
| `backup` Restore Points and Downloads · Restore Points | S T | **Four cards (65601, 65635, 65667, 65675).** Main: Download a Copy, or Save Restore Point. | Restore Connect, the danger action, behind "Restore Connect from This File?" (65836). Restore This Point. Download the Copy from Before the Last Restore. Download the Training History. | "No Restore Points Yet. …" · "Unable to Restore. No changes were made. Try Again." | Start of Year, Change History | **Refine → A6.** Safe exports, the full restore and the content restore become separate tasks, with their exact effects and previews. **A change here stops and asks him.** | adminSiteBackup, adminPreviousBackup, adminSnapshotSite, adminRollbackSite, siteVersions, adminRestoreBegin, adminRestorePart, adminRestoreBackup [s]; adminTrainingCsv [a]; rateStatus |
| `yearsetup` Start of Year | S T W | Three steps: Choose What to Download, Fill It In, Upload and Apply. Main: Apply Changes. | Choose Completed File. Applying saves a restore point first, then runs the importers. | "Unable to Read This File. …" · "Unable to Save Changes. A restore point could not be saved." | Import Roster, Bulk Add, Resources, Link Addresses, People Finder | **Keep.** It is already a guided task with a restore point before Apply. | yearSetup, adminSnapshotSite, adminMarkYearSetup [s]; through `yearSheets()` (64126–64145): adminImportPeople, adminImportTrainingPlan, adminImportLinks, adminImportContacts, adminImportResources, adminImportEvents |
| `concernuse` Concerns Tracker · Concerns | S T | Your password first, then who pressed Concerns and Report a Concern, by period. | View Details, Start Over. Read only, with no export. | "Nothing has been recorded in this period." | Resource Use | **Keep.** It keeps the extra gate and the no-export boundary. | adminConcernUsage [s] (router) |
| `reports` Issue Reports | S | Open reports, with a Show filter. **Copy for Claude leads (70224).** | Mark Fixed, Dismiss, Reopen, and Open Reports as Text. **Mark Fixed pays the reporter (70271–70273).** | "No open reports" · "No reports" | Resource Suggestions | **Refine → A6.** Copy for Claude becomes secondary. Mark Fixed keeps its reward. Editing the item stays apart from marking it fixed. | adminReports, adminSetReport [s] |
| `editlog` Change History · Changes | D | Every saved change, with who made it, when, and the previous value. Filter, then read. | Download; filter defaults, set by a super admin. | — | History, every editor | **Keep.** It is read only, with its filters kept. | adminEdits, adminEditsCsv [a], adminSetEditLogDefaults [s] (router); savePrefObject [u] |
| `changelog` Version History · Versions | D T | Opens the Changelog module, at `#/module/changelog`. | — | — | — | **Keep.** It is a module reached by its own address. | none |

### Addresses that land somewhere else

`renderAdmin`, measured. A non-admin is sent to `#/home`.

| Address | Lands on |
|---|---|
| `eventtags` | `#/admin/events` |
| `add` | `#/admin/training` |
| `permissions` | `#/admin/people` |
| `tidy` | sets `TIDY_OPEN`, then `#/admin/import` |
| `yearsetup-new` | `#/admin/yearsetup` |
| `areapages` | `#/home` |
| `trainingcontent` | `#/module/compliance` |
| `section/<group>` | that group's section page |
| `person/<id>` | Individual Account |
| `person` | `#/admin/people` |
| `addperson/<id>` | `person/<id>` |
| a super-only pane, for a director | `#/admin` |
| an unknown pane | the first group's section page, else `#/home` |

Every row above must still land after A2, A3, A4 and A6. A new focused view is a new card in its existing pane, or a
new registry entry with its own unique nav label (`gates/rules.mjs` RULE 5). It is never a CSS-hidden block.

### Actions with no screen (three, confirmed)

The scan followed the wrappers, the tables and the ternaries. Seventeen first looked uncalled. Fourteen are in fact
called through `volAdminCall`/`volAdminLoad`, `yearSheets()`, the backup ternary at 65732 and 65739, and the
event editor. Three really have no screen.

| Action | Tier, file | What is wrong | Proposed owner |
|---|---|---|---|
| `adminSaveSpillDesk` | super, `content.mjs:1938` | Its comment says "A super admin sets them in Admin once". **No screen sets them.** Only its label (1983), the Mock (13873) and the tier map (67586) mention it. | Resources, or People: **his choice** |
| `adminSetPersonArea` | super, `people.mjs:523` | **No screen sets one person's directorate.** Only its label (1985), comments, the Mock (21230) and the tier map (67569) mention it. | A super-only control on Individual Account: **his choice** |
| `adminEventPurgeStatus` | admin, `events.mjs:1659` | It is granted in the Mock (2882, 20266) and nothing reads it. | Events (A4), or the private Health view (CONNECT-STATUS) |

### Find in Admin

- A hit shows only the nav label: "Items", "Records", "Pages", "Use", "Notice". Proposed (A6): show the group or
  the title beside it.
- `links` has an empty note. `import` had one too, until A2 gave it a note on 25 Oct.
- `addperson`'s note promised updating, which was ruled out on 3 Aug 2026. A2 rewrote it on 25 Oct.
- No two panes share a nav label (RULE 5 holds).

### The §3 findings of his prompt, re-verified at today's lines

All are confirmed except two:
- **History's twelve reads** were fixed in PLAT-C4.
- **The roster's file actions** conflict with AM7-18 (5 Oct 2026, amendment 7): "near the top of that People view;
  one clear group, not another crowded toolbar; same permissions and behaviour". A1 moves nothing. A6 asks him
  which ruling stands.

### Open choices, and why no preview was built

The lane holds previews and questions for him: "previews and questions wait for him". So **no preview was built
in this run**, and none was published. Two choices are open, and each goes to him as a multiple-choice question:
1. Where the SPILL desk links get a screen.
2. Where one person's directorate is set.

Everything else in the tables is either a settled §2 decision or a "Keep" with its reason.

---

## Open work carried forward

Not re-litigated here — this is the deduplicated live list. Everything else went to the archive.

**On the site**
- Events conformance, 29 items
- **Found 14 Aug 2026 during the copy batch, documented rather than fixed — he asked for a bounded
  session and these are outside it.**
  - The compliance track's sub-navigation lists **"Overview" twice**, and the previous-module
    button reads `Previous Module  : Overview` with a double space before the colon. Both visible
    at `#/module/compliance/eligibility`. One is a duplicated entry, one is a join; neither is copy.
  - ~~The area page's own "Edit Page" button is still called that.~~ **SETTLED 14 Aug, closing
    round: it KEEPS the name.** The two controls do different jobs. Do not "tidy" this.
  - The **Home spotlight is reachable from nowhere** — "Show Me Around" was its only opener.
    **SETTLED 14 Aug, closing round: leave it unreachable, do not delete it and do not re-home it.**
    The FIRST-RUN tour is a different feature and is untouched and working.
  - `#/admin/signin` still says **"The 100 most recent sign-ins are retained."** He named only the
    refused-attempts counter, which is gone. That sentence is a RETENTION PROMISE and the code
    behind it is a DISPLAY limit (`netlify/actions/people.mjs`, `ORDER BY ts DESC LIMIT 100`) —
    nothing deletes a sign-in row, ever. It is false as written and it is the highest-risk kind of
    sentence there is. Fix it in the next batch, in the same edit as the wording it replaces.
- Admin rebuild, 21 panes — 18 real renderers (one of them hidden) and 3 signposts that redirect out.
  Do not write this number again: `node gates/route_manifest.mjs` prints it, measured, every run
- Weekly meetings section (`WM-1`) — the largest single spec in the queue at 14.9 KB
- Peer support groups (`PSG-1…5`), wizards (`WIZ-1…5`), compliance (`CMP-1…7`)
- Instagram embed height — needs a person looking at the live page, not more code
- **11 unterminated comments in `repo/assets/css/intranet.css` swallow about 97 declarations**,
  all between lines 2680 and 3061 — the events view switch, the date block, the round pencil, the
  sign-up pills, the calendar grid, the search overlay. Closing them restores all 97 at once and
  repaints the whole events page, so it is an approvable change, not a tidy-up. Do it inside the
  events conformance batch, not before it. *Half a day, and every hour of it is looking at the page.*
- ~~**`DEF-A607`, the training row with no button.**~~ **CLOSED, verified 2026-08-15.**
  `netlify/lib/builtin-training.mjs` is generated by `ops/build_public.mjs` from
  `repo/modules/training.json` with `module` and `url` on every requirement, and is imported by
  `netlify/actions/training.mjs` — so the server knows a built-in's module and its own guard can
  fire. `ops/p8_traintile.mjs` asserts the part no screenshot could show, that a completion posted
  without going through the module is refused, and it runs green in tier 1 against a real server.
  Limit: that probe's database is the demo fixture, so a production plan row the fixture does not
  hold could still differ. **Do not re-open without new evidence from the live site.**

**The check harness — found 14 August, none of it fixed**

Run one dimension at a time; the whole registry exceeds the container's per-command limit.

- **`ops/audit.mjs --dimension=honesty` must not be run.** `gates/cal_honest.mjs:48-52` calls
  `ops/audit.mjs` with a bare `T0` argument the rewritten runner ignores, so the child re-runs the
  entire 129-check registry *including `cal_honest`*, once per case, unbounded. It survives a kill
  and leaves deliberate calibration breaks live in the working tree. *An hour to fix; it is a wrong
  argument, not a design problem.*
- **`gates/roundtrip.mjs` reports 8 P0 and every one is a stale anchor, not a broken flow.** It
  matches the crop dialog's confirm button on `/use this/i` where the button reads "Use Photo"; it
  gates on `#ev-name`, which the event-form de-duplication removed; it queries `[data-f="where"]`,
  which appears zero times. Four flows of twelve round-trip. *Half a day, and it is the highest-value
  half day in this list — the gate is currently unreadable either way.*
- **`gates/cal_inplace.mjs` catches 0 of 6.** All six anchors are the event-form functions one
  refactor de-duplicated. *An hour.*
- **`gates/editing.mjs` throws** on a null `.scrollWidth` at line 607 and prints no findings line;
  **`gates/verify_v8.mjs` times out** clicking `#area-edit`, which only renders when `mayEdit`, so 39
  of its checks never run. Both read as DID NOT RUN. *An hour each.*
- **`--dimension=probe` has never been run** — ~85 browser checks, serially. Not a pass; a gap.

**Process**
- ~~**Mine `_archive-20260814/AUDIT.md` and `AUDIT-CHECKS.md`, then write them off.**~~ **DONE
  2026-08-14.** 207 claims classified against the code, not the document: 54 already covered by a
  registered check, 38 stale (the four Admin navigation findings the audit leans on are all fixed
  and provably so), 31 judgement, and 84 still true — collapsing to **18 registrable checks**.
  The two files are now history. The 18, in rough value order, none yet registered:
  1. `honest_registry` — H1–H5 read `gates/checks.json` (18 rows) while every runner reads
     `gates/registry.mjs` (136). **118 registered checks are audited by nothing.**
  2. `route_manifest` — nothing asserts `routes.json` is complete against `ADMIN_PANES`.
  3. `leaks` — the static-output battery. `ops/publish.mjs:16` already promises a
     `gates/leaks.mjs` that does not exist.
  4. `canary` — the audit calls it "the highest-value single thing in this whole document", and
     `find -iname "*canary*"` returns nothing.
  5. `tier_matrix` — every action x {anon, member, dir-A, dir-B, super}. `p2_smoke` bootstraps
     ONE super account and its own header claims member and director passes that do not exist in
     the file.
  6. `admin_vocab` — `build_public.mjs` copies one bundle for every tier, so 54 `api("admin…")`
     names and every pane title are readable signed out. **Decide this during the Admin round,
     not after the panes are rebuilt.**
  7. `docs_figures` — H10 polices 3 live paths of 7 and none of the six governing documents,
     and `if (txt === null) continue` makes a dead path silent.
  8. `root_honoured` — five registered gates never read `BSI_ROOT`.
  9. `publish` and `cal_publish` are not in `registry.mjs` at all — one row.
  10. `api_headers` · `headers` — `json()` sets only content-type and cache-control, and
      `netlify.toml`'s header block does not reach functions. No CSP anywhere.
  11. `back_after_signout` · `concurrency` · `edges_text` · `edges_double` · `perf_routes` ·
      `perf_linearity` · `tools_wired` · `action_count_derived`.
  **Also found, and reconciled 6 Oct 2026 (SWP-25):** H8's hard-wait ceiling stood at 402; the tree now carries 144
  `waitForTimeout(` call sites in `gates/*.mjs`, the ceiling is 144 in `gates/measured.json`, and H8 fires at 145.
- **Repoint the six gates at `gates/routes.json`** — one line each, at the `const` that holds
  the hand-written list. Two riders: `editing.mjs` asserts a fixed check count, and `ux3.mjs` also
  needs the five pseudo-states. *The pointer to `gates/README.md` that used to be here named a file
  that does not exist — CONT-17a, 16 September 2026.*
- **Consolidate the laptop's four package copies** into one dated backup — his ruling 2026-08-14.
  Compare first and report anything in a copy that is missing from the live package. ~3.9 GB.
- Fix `ops/_export_overrides.mjs` — it writes `instances: 1` for all 8,497 records because the
  counter is stored under one key shape and read under another
- Reconcile the two observation logs — the fork was flagged 2026-08-09 and never closed
- Settle the action count from the code and write it nowhere but a command
- Fix `queue_integrity.py`'s calibration — the check that catches lost acceptance criteria cannot
  currently prove it still works

**Written off** — the twenty-eight `A0xx` asks from 2026-07-31, which cite `Code.gs` and pre-Netlify
tier assignment and have not been revisited in two weeks, and `LEDGER-L1-20260731.md`, which
promised four sessions and produced one against a package version that no longer exists. Both are
in the archive. Re-open by name if something in them turns out to still matter.

---

## Waiting on Nicholas

**All seven answered 16 October 2026**, with the rest of his waiting list, as tappable questions. The full table is
`QUEUE.md`, *HIS ANSWERS OF 16 OCTOBER 2026 — THE WAITING LIST, CLEARED*.

1. ~~The workers' compensation supervisor of record.~~ **Confirmed:** the person the Business page's injury row already
   names (`repo/modules/contacts.json` c12) is still the supervisor of record.
2. ~~Secret-scanning push protection.~~ **Closed:** the repository stays private.
3. ~~Do the super admins belong to at least two people?~~ **Yes**, his answer. The count is still a dated snapshot;
   re-count at `#/admin/people`, Role filter → Super admins.
4. ~~Widen the events file to all directors?~~ **No:** super admins only, his 14 Aug ruling stands.
5. ~~The ten inferred weekly-meeting contacts.~~ **Leave them as they are.**
6. ~~The 56-block helper-text table.~~ **Strike every sentence he has not approved** (SITE-2).
7. ~~Approve go-live after events conformance.~~ **Closed:** Connect is live, and the events layout was closed on 6 Oct.

What still needs his hands is in the STATE block's `needs:` line, never here.
