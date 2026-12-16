/* START OF YEAR — the one place the year's pass is defined.
 *
 * Same rule as the field registry: the screen and the marks stored against the year all
 * read these lists, so adding a sheet or a review item here makes it appear everywhere
 * with no other edit.
 *
 * THE PASS, as it stands after C-9 (13 November 2026). Four parts, in order: choose the
 * sheets and download one workbook; fill it in and upload it; read one combined preview
 * of what the whole file would change, then apply — a restore point is taken before the
 * first importer writes, and afterwards the screen offers that point back as an undo;
 * and check who can reach what — the access review below, signed off by a super admin.
 * The screen guides and records; the importers and the rollback act.
 *
 * WHAT A RESTORE POINT DOES NOT HOLD. Site versions carry the content stores only —
 * never the roster, credentials or progress — so the undo restores the Training, Links,
 * Contacts, Resources and Events sheets and says on its face that a People sheet change
 * stays. That is the standing shape of adminSnapshotSite and adminRollbackSite, not a
 * choice made here; widening it is a backup change, not a Start of Year one.
 *
 * Marks are stored per academic year (yearsetup_<year>, yearsetup_review_<year>,
 * yearsetup_apply_<year>), so on 1 July the new team starts blank — the same rule
 * progress already follows — and last year's stay readable. Nothing is deleted.
 *
 * KEEP IN STEP WITH THE MOCK. app.js carries a generated copy of SHEETS so demo mode can
 * answer; ops/p3_yearsetup.mjs fails if the two ever differ. The review items need no
 * second copy: they travel in the yearSetup reply itself.
 */

/* ===== SOY-6, 26 August 2026 - THE STEP LIST IS GONE.
   GROUPS, STEPS, STEP_IDS and stepCount() were deleted here. The grep was exhausted before
   they went: netlify/actions/people.mjs and ops/p3_yearsetup.mjs were their only readers and
   both were rewritten in this same commit. Last year's ticks are still in the store under
   yearsetup_<year> and nothing deletes them - they simply stop being counted, which is the
   same thing that happens to them every 1 July. */

/* ===== SOY-1, 26 August 2026 — THE SHEET LIST, BESIDE THE STEP LIST =====
   Added, never replacing. Everything above this block is exactly what it was, so the
   fourteen-step checklist, its ticks, its count and the Admin side card are unaffected by
   this commit in every respect including their stored data.

   A sheet has no `route` — there is nowhere to go, the work happens on the screen — and no
   `what`, because that field WAS the helper text the 19 August ruling removed.

   `exists: false` names an importer SOY-4 still has to build. The screen reads it and shows
   that sheet as download-only rather than offering an Apply that would 404. */
export const SHEETS = [
  {
    "id": "people",
    "title": "People",
    "action": "adminImportPeople",
    "exists": true
  },
  {
    "id": "training",
    "title": "Training",
    "action": "adminImportTrainingPlan",
    "exists": true
  },
  {
    "id": "links",
    "title": "Links",
    "action": "adminImportLinks",
    "exists": true
  },
  {
    "id": "contacts",
    "title": "Contacts",
    "action": "adminImportContacts",
    "exists": true
  },
  {
    "id": "resources",
    "title": "Resources",
    "action": "adminImportResources",
    "exists": true
  },
  {
    "id": "events",
    "title": "Events",
    "action": "adminImportEvents",
    "exists": true
  }
];

export const SHEET_IDS = new Set(SHEETS.map((s) => s.id));
export const sheetCount = () => SHEETS.length;

/* ===== C-9, 13 November 2026 — THE ACCESS REVIEW, BESIDE THE SHEET LIST =====
   The five things a year can quietly get wrong about who can reach what, named once
   here and read by the yearSetup reply, the screen and the sign-off. The order is the
   decision's (overnight audit, C-9): super count, grants list, SPILL Admin holders,
   Concerns holder, ownership-table seconds.

   The first four are read live off the roster and the code each time the screen opens
   (yearReview, netlify/actions/people.mjs) — this list stores no second copy of who
   holds what. The fifth has no list to read: the ownership table lives in
   docs/RUNBOOK-backend.md and its second holders are the owner's to name, so the item
   is the reading itself, confirmed by its tick. */
export const REVIEW_ITEMS = [
  { id: "supers",    title: "Super admins" },
  { id: "grants",    title: "Additional Permissions" },
  { id: "spill",     title: "SPILL Admin" },
  { id: "concerns",  title: "Concerns Tracker" },
  { id: "ownership", title: "Ownership table" },
];

export const REVIEW_IDS = new Set(REVIEW_ITEMS.map((i) => i.id));
export const reviewCount = () => REVIEW_ITEMS.length;
