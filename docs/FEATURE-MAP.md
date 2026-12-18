# FEATURE MAP — Badger SPILL (badgerspill.org)

Every page and screen under its **exact on-screen name**. A name that is not in
this map is **flagged, never guessed**: if a brief or a build names a screen that is
not listed here, stop and verify the name against the code (or the live site)
before using it, and add the verified name to this map in the same build.

Seeded 7 December 2026 from `main` at `c44fd8fb` (set 9; Workstream 5, board
Q-1168). Sources: the public pages in `site/` (names from each page's `<title>`);
the portal's sections and items in `site/assets/js/portal/shell.js` (`SECTIONS`
and `MORE`), with names resolved in the copy files `site/shared/copy/portal.mjs`
and `site/shared/copy/applications-internal.mjs` (the `T("portal.nav.…")` entries);
portal route patterns from the `routes` exports across `site/assets/js/portal/`;
Operations tab names from the `T("ops.tab.…")` entries in
`site/shared/copy/portal.mjs` and `site/shared/copy/portal-admin.mjs`. Entries
whose on-screen name could not be verified from the code on the base commit are
marked **UNVERIFIED**.

**Keeping it current is part of done** (see the definition of done in
`docs/BUILD-AND-PREVIEW.md`): a build that adds, renames or removes a page or
screen updates this map in the same branch.

---

## 1. Public pages (no sign-in)

| Path | On-screen name (page `<title>`) |
|---|---|
| `/` | Badger SPILL (the public home page / SPILL submission entry) |
| `/embed/` | Submit a SPILL — Badger SPILL |
| `/response/` | Your SPILL Responses |
| `/apply/` | Apply to Be a Student Supporter · Badger SPILL |
| `/join/` | Your Onboarding · Badger SPILL |
| `/info/` | Badger SPILL (information page; its `<title>` carries no page name of its own) |
| `/status/` | Badger SPILL Status |
| `/platform/` | SPILL Platform Admin |
| `/records-…/` | The records page, served at an unlisted path recorded in the repo as `site/records-d5zqrrql6dlk05jwj9/` — its on-screen name is UNVERIFIED |
| `/404.html` | UNVERIFIED |

## 2. The portal (`/portal/`, title “Badger SPILL Portal”)

The portal shell has three sections, a **More** menu, and a **Tools** menu. Section
and item names below are the exact copy defaults for their `portal.nav.*` keys.

### Sections

| Section (route) | On-screen name |
|---|---|
| `#/` | Today |
| `#/spills` | SPILLs |
| `#/people` | Supporters |

### Items in the sections

| Route | On-screen name | In |
|---|---|---|
| `#/setup` | Set Up SPILL | Today (only while a campus is being set up) |
| `#/queue` (also `#/cases…`) | Case Queue | SPILLs |
| `#/triage` | Replies & Exceptions | SPILLs |
| `#/local-resources` | Local Resources | SPILLs (standalone campuses only) |
| `#/training-sessions` | Training Sessions | SPILLs (standalone campuses only) |
| `#/leadership` | Leadership Review | SPILLs |
| `#/assignments` | My Assignments | SPILLs |
| `#/people` | Overview | Supporters (behind ⋯ on the section bar) |
| `#/applicants` | Applicants | Supporters |
| `#/advancement/review` | Leadership Applications | Supporters (behind ⋯ on the section bar) |
| `#/membership` | Membership | Supporters |
| `#/directory` | Directory | Supporters (and in the Tools menu) |
| `#/practice-review` / `#/practice-send` | Practice (the two tabs are “Practice Review” and “Send Practice”) | Supporters |
| `#/coverage` | Coverage | Supporters |
| `#/myforms` | My Forms | Supporters |
| `#/practice` | Practice SPILL | Supporters |

### The More menu and the Tools menu

| Route | On-screen name |
|---|---|
| (Mail home) | Mail |
| `#/concern` | Report a Concern |
| `#/directory` | Directory |
| `#/content` | Website & Email |
| `#/ops` | Operations |
| `#/purge` | Identity Mappings |

The Tools menu (the grid menu) carries, under the heading “Tools”: Mail ·
Report a Concern · Directory · Settings · Help & Tutorials — of these, “Settings”
is the label of the menu's settings entry (`portal.nav.moreTools`) and
“Help & Tutorials” is the help tool's name as recorded in `shell.js`; the exact
labels of the remaining grid entries are UNVERIFIED in this seed.

Other shell names: the account page is reached from the account menu; its route is
`#/account` and its on-screen name is UNVERIFIED in this seed. The help centre is
at `#/help` (UNVERIFIED name). Announcements are at `#/announcements`
(UNVERIFIED name).

### Operations tabs (`#/ops/…`)

Tab names are the exact `ops.tab.*` copy defaults.

| Tab | On-screen name |
|---|---|
| health | Health |
| queue | Mail Queue |
| settings | Settings |
| roles | Roles & Permissions |
| signins | Sign-ins |
| testAccounts | Test Accounts |
| opens | Email Opens |
| metrics | Service Metrics |
| bugs | Bug Reports |
| audit | Activity Log |
| recruitment | Recruitment |
| announcements | Announcements |
| testing | Development |

The tab list a signed-in person sees is served with their session
(`OPERATIONS_TABS` is filled from the server answer in
`site/assets/js/lib/staff-data.js`); the names above are the copy defaults for
every tab key the copy files define. A tab whose key is not in this table is
flagged, never guessed.

### Mail tabs

Mail is one area with its own tabs; the copy names verified in this seed are
“Mail” (the area), “Held Mail” and “Reminders” (`portal.nav.held`,
`portal.nav.reminders`). The full tab set is defined in
`site/assets/js/portal/mail-tabs.js`; tab-by-tab names beyond these are
UNVERIFIED in this seed.

## 3. Portal routes with no verified name in this seed

These route patterns exist in the portal's route tables; their on-screen names
were not verified from the copy files in this pass and are marked UNVERIFIED.
Most are detail or sub-pages of the named areas above.

`#/ai-policy` · `#/write` · `#/held` (but see Held Mail, §2) · `#/reminders`
(but see Reminders, §2) · `#/signin` · `#/set-password` · `#/testing` (the area
whose tab name is “Development”) · `#/spills` detail and `#/cases` detail routes ·
`#/advancement` routes other than `#/advancement/review`.

## Counts (seed, 7 December 2026)

- Public pages: **10**. Portal sections: **3**. Named portal items: **17** in the
  sections, **6** in the More menu, **13** Operations tabs, **3** Mail names.
- Portal route patterns found in the route tables: **35**. Rows carrying an
  UNVERIFIED name: 6 (2 public pages, the account page, the help centre,
  announcements, and the Tools-menu note), plus the route group in §3.
