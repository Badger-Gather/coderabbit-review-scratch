# Executive — design record

Last updated 12 November 2026. Status: **audited, previewed, and ported 12 November 2026
(branch `directorate-executive-port-2026-11-12`). Not published — publishing is the
owner's push.**
The preview is `directorate-previews/DIR-EXECUTIVE-PREVIEW.html` in the directorates worktree.

Area id `executive`. Ownership hue: **red** once the second palette is retired — the registry's
accent block gives this area indigo `#4F4F7D`, one of the three disagreements his ruling of
15 August 2026 settles.

**No design record existed for this page before this run** — this file is new, created
12 November 2026. Recovered instead: an archived August preview (`EXEC-AREA-PREVIEW.html`,
in the September archive), read and set aside, because a shared-shell renderer shipped for this
page after August (`dpLeadershipHead`, `dpAuthority`, `dpApply`) and the shipped page is the
later word.

---

## Selected layout

Balanced (settled 15 Aug 2026). Crumb · photo hero — title, intro, **no counts line** (ruled
off 12 Nov 2026) · Leadership full width · Governing Documents full width · two-column body —
main: Join the Team, In Executive; side: Who to Ask, Forms and Tools. (Professional
Development stood first in the main column in the confirmed preview; it was removed by the
owner's reversal of 12 Nov 2026, 17:15 — see the Confirm addendum below.)

Measured on the refreshed preview at 1280, with the Professional Development section drawn:
main 893 px, rail 607 px — 286 px apart, inside the 600 px ceiling. Measured on the shipped
page (seeded rig) at 1280: main 583 px, rail 998 px.

## Shared modules used

| Module | Why it is here | Anything non-standard |
|---|---|---|
| Area header (photo hero) | every page | no counts line — see Open decisions |
| Who to Ask | every page | three rows, this page's own pick from the store |
| Module list — "In Executive" | every page | all three modules are site-wide (People · Report a Concern · Shoutouts); none is this team's own work |
| Quick links — "Forms and Tools" | the destinations are outside the site | four entries owned by this team |
| The team's own cards slot (`#area-own`) | every page | slot kept; rendering is OFF site-wide by his ruling of 24 Aug 2026, and the demo seed holds no cards for this area |

## Custom modules used

| Module | Problem it solves | Why nothing shared covers it | Cost class |
|---|---|---|---|
| **Leadership** (`dpLeadership`) | who holds authority is this page's subject, not a contact reason | Who to Ask answers reasons; this shows the posts themselves, as a balanced pair | **Adapter** — the roster read the page already makes; `EXEC_POSTS` + `execFill` resolve the person from the post at render time |
| **Governing Documents** (`dpAuthority`) | the documents that define the authority, opened at the authoritative copy | a link list buries them among tools | **Direct** — link registry |
| **Join the Team** (`dpApply`) | the way in, as two application cards | — | **Direct** — shipped addresses + link registry |

## Data sources

Per module: the action or file, the fields read, whether the server KNOWS each field.

| What | Where it comes from | Known or passed through |
|---|---|---|
| Title, intro, photo | the area record, edit keys `area:executive:*` | known |
| Leadership posts and people | `directory` (tier user); posts stored in `EXEC_POSTS`, people resolved by title at render | known — a vacant post shows as vacant ("Not Set") |
| Leadership photographs | stored against the POST, not the person, so a handover leaves the photo as the thing to replace | known |
| Governing Documents | link registry — 2 cards (The Constitution · AI Use Policy and Guidelines) | known |
| Who to Ask reasons | `repo/modules/contacts.json`, filtered to `executive` — **3 stored**: Report a Concern or Mistake · Media Requests · Board Advisor | known; people resolved from the roster, never typed |
| Modules | `repo/modules/registry.json`, filtered to `executive` — **3 filed, 3 visible** | known |
| Forms and Tools | link registry, 4 entries owned by this team | known |

Modules with `area: ""`: **4** (Help · Privacy Notice and Terms · Version History · Design
System), all hidden, appearing on no page — the same four on every directorate's audit.

## Links still needed from Nicholas

| Owed | What it blocks |
|---|---|
| Whether governance material beyond the two cards belongs here or stays in the resource finder (owed since the August brief) | the Governing Documents section's final size |

## Technical dependencies

- No new action, no new field, no new route proposed. Everything in the preview is Direct or
  the one Adapter (Leadership) that already shipped.
- `#area-people` and `#area-own` are kept and unmoved. `#area-leaders` is the existing slot.
- The leadership names and roles carry **no** `data-edit` key, deliberately: they are resolved
  values, and an override would be overwritten on the next render.
- `tools/preview_check.py` on the refreshed preview: **no findings**.
- On the seeded rig the roster holds no Executive titles, so all four posts draw vacant there.
  That is a fact about the rig, recorded so the "now" screenshot is read correctly.

## Open decisions

| Question | Who decides |
|---|---|
| Does this page get a counts line in the header? | **Ruled 12 Nov 2026: leave it off** |
| Does the Professional Development section join the page? | **Ruled 12 Nov 2026: added at Confirm, then REMOVED by his reversal the same day at 17:15 — the section is not built** |
| Whether the organisation's advisor belongs on this page beyond the stored "Board Advisor" Who to Ask reason — ruled off for Wellness & Support's page; never asked for this one | Nicholas, when he takes the port up |

## Special responsive behaviour

None beyond the standard: one column under 1000 px, main first; the leadership pair is a
two-column grid that wraps with the page.

## His rulings, quoted

- 15 August 2026 (shared standard, inherited): Balanced shape · the photograph is the page top ·
  Who to Ask is three rows of reasons with the person resolved, only the rows that exist ·
  nothing important starts collapsed · colour is the ownership hue · a section set is fixed at
  design time.
- August 2026: the "Other Questions" Who to Ask reason was dropped by his ruling; the store no
  longer holds it (the August brief counted four reasons for this area; the store holds three).
- 28 August 2026: the Handbook card was deleted from the Governing Documents code; its
  link-registry entry stays on the Links page.
- 12 November 2026 (owner direction for this run): "bring the other directorate pages up to
  date, look at how SPILL handles itself… I want to keep them photo first."

---

## 12 November 2026 — Confirm: the owner's rulings

The owner answered both Executive questions on 12 November 2026 (tappable answers,
recommended options taken). Both move out of "Open decisions" above and into ruled state;
the earlier text stands as the record of how they were asked.

- **Header counts line: "Leave the counts line off"** — this page does not get a
  `#dp-head-meta` counts line. The preview draws none, and a port must not add one.
- **Professional Development: "Add Professional Development"** — the section joins the
  page, drawn from existing resource records (Direct), in the main column as previewed.
  **The specific resources he would name are still owed content**: the section design
  stands, and its contents are confirmed with him before any port ships it. The preview's
  three entries remain fictional placeholders until then and must not ship as contents.

The preview already drew the confirmed state on both points, so Confirm changed no
drawing — only this record and the preview's grounding block. Preview balance: main 893 px,
rail 607 px at 1280. `tools/preview_check.py`: no findings. Nothing ported, nothing
published; the port plan is in the 12 November summary handoff.

**Reversal, 12 November 2026, 17:15 — Professional Development is REMOVED.** Nicholas:
"for exec get rid of the PD section." The "Add Professional Development" ruling above is
reversed: the Executive port does not build the section, its placeholder entries are void,
and no content is owed for it. The section is struck from the preview and the ruling is
struck in `docs/DECISIONS.md` (top entry, 2026-11-12 17:15), both carried out in the
Executive port. The counts-line ruling stands unchanged.

---

## 12 November 2026 — Port

Ported on branch `directorate-executive-port-2026-11-12` (off published main `95637d4`),
after the owner approved the Business Development port. **The port changed no code.** The
one code change the written port plan carried — adding the Professional Development
section — was reversed by the owner before the port ran (the 17:15 ruling above), and the
other ruling (no counts line) is an absence the shipped page already honours. What the
port did:

1. **Verified the shipped page against the confirmed state, minus the removed section,**
   on the seeded rig: photo hero with no `#dp-head-meta`; Leadership full width (the four
   posts, vacant on the rig roster); Governing Documents (2 cards); then Join the Team and
   In Executive (3 modules, all site-wide) in the main column against Who to Ask (the
   three stored reasons) and Forms and Tools (4 entries) in the rail. Nothing starts
   collapsed; no Professional Development heading, text or edit key anywhere on the page.
2. **Struck the Professional Development section from the record:** this file (the layout,
   module and data rows above), `docs/DECISIONS.md` (a reversal entry at the top,
   2026-11-12 17:15, and ruling 6 of the Confirm entry marked reversed), and the executive
   preview in the audit worktree (the section and its classification row deleted; the
   grounding block records the strike; `tools/preview_check.py` re-run — no findings).
3. **Balance, measured on the rig at 1280:** main 583 px, rail 998 px — 415 px apart,
   inside the 600 px ceiling, and identical to the audit's measurement of the shipped
   page. At 390 px the page stacks in one column, main first, with no sideways scroll
   (scrollWidth = innerWidth = 390) and no console errors at either width.
4. **Suites:** the render gate on all six area pages + Home — clean; the map gate — OK.
   A full un-narrowed `ops/check.mjs` was not run (several writers' suites are sharing
   the Mac tonight); it remains for the merge/publish gate, as with the earlier ports.
   The editable gate was not re-run: the port adds no edit key, which is the only surface
   of this page that gate would have caught.

Named, not built — the same two flags the earlier ports recorded: the registry `accent`
blocks stand as found (this page's block names indigo where its ownership hue is red;
retiring them touches all five pages at once and stays a separate decision), and
`data-block-list="contacts"` is still one literal rendering shared by all five area
pages. One post-publish Verify item: the leadership posts and the Who to Ask rows
resolving against the live roster — the rig roster holds no Executive titles, so all
four posts draw vacant there and all three reasons stand in as "No One Assigned".
