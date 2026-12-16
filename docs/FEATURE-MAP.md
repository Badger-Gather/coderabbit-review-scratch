# FEATURE MAP — Connect (Badger Supports intranet)

Every page, panel and control name a builder may need, under its **exact on-screen
name**. A name that is not in this map is **flagged, never guessed**: if a brief or a
build names a screen that is not listed here, stop and verify the name against the
code (or the live site) before using it, and add the verified name to this map in the
same build.

Seeded 7 December 2026 from `main` at `5a6b1e0d` (Workstream 5, board Q-1166).
Route list: `gates/routes.json` (174 routes — the same list the route checks walk).
Module and area names: `repo/modules/registry.json` and each module's own JSON in
`repo/modules/`. Admin pane names: the `ADMIN_PANES` table in
`repo/assets/js/app.js` (the `title:` of each pane, with its group from
`adminGroups()` in the same file). Entries whose on-screen name could not be verified
from the code on the base commit are marked **UNVERIFIED** — the route is real, the
name is not yet confirmed. This map is a name index, not a design document: `MAP.md`
says where code lives, `docs/DECISIONS.md` and `doc/adr/` say why.

**Keeping it current is part of done** (see the definition of done in
`docs/BUILD-AND-DEPLOY.md`): a build that adds, renames or removes a page, panel or
control updates this map in the same branch.

---

## 1. Member-facing pages (61 routes)

| Route | On-screen name | Source |
|---|---|---|
| `#/` and `#/home` | Home (hero: “Welcome to Badger Supports Connect!”) | `repo/modules/registry.json` home section |
| `#/account` | UNVERIFIED | route in `gates/routes.json` |
| `#/records` | UNVERIFIED (member records-request page, added in the 6 Dec 2026 publish on this base) | route in `gates/routes.json` |
| `#/announcements` | UNVERIFIED (the Home card that leads here is labelled “Announcements & Newsletters”) | `repo/modules/registry.json` home cards |
| `#/announcements/nl-demo1` | UNVERIFIED — demo newsletter route carried in the route list | `gates/routes.json` |
| `#/notice` | UNVERIFIED | route in `gates/routes.json` |
| `#/events` | Events | `app.js` (`app:top:events`) |
| `#/events/month`, `#/events/weekly`, `#/events/weekly/month`, `#/events/both/month` | Events — sub-view names UNVERIFIED | routes in `gates/routes.json` |
| `#/events/past` | Events — sub-view name UNVERIFIED | route in `gates/routes.json` |
| `#/events/yours` | Events — sub-view name UNVERIFIED | route in `gates/routes.json` |
| `#/events/signup` | Events — sub-view name UNVERIFIED | route in `gates/routes.json` |
| `#/events/hidden` | Events — sub-view name UNVERIFIED | route in `gates/routes.json` |
| `#/events/evseed1` | UNVERIFIED — seed event detail route carried in the route list | `gates/routes.json` |
| `#/resources` | Resources | home quicknav label in `repo/modules/registry.json` |
| `#/resources/c/mental_emotional_health` | Resources — category page; category name pattern, exact label UNVERIFIED | route pattern in `gates/routes.json` |
| `#/resources/s/food` | Resources — section page; exact label UNVERIFIED | route pattern in `gates/routes.json` |
| `#/org-chart` | UNVERIFIED (the Admin pane of the same area is “Org Chart”) | route in `gates/routes.json` |
| `#/org-chart/design` | UNVERIFIED | route in `gates/routes.json` |
| `#/person/<email>` | A member's profile page — the heading is the person's own name (dynamic) | route pattern in `gates/routes.json` |
| `#/quiz` | UNVERIFIED | route in `gates/routes.json` |
| `#/games` | UNVERIFIED | route in `gates/routes.json` |
| `#/play/badger`, `#/play/buildings`, `#/play/compass` | UNVERIFIED — game routes | routes in `gates/routes.json` |

### 1a. Directorate (area) pages — `#/area/<id>`

Names are the `title` of each area in `repo/modules/registry.json`.

| Route | On-screen name |
|---|---|
| `#/area/engagement` | Engagement |
| `#/area/programs` | Programs |
| `#/area/wellness` | Wellness & Support |
| `#/area/business` | Business Development |
| `#/area/spill` | Badger SPILL |
| `#/area/executive` | Executive |

### 1b. Module pages — `#/module/<id>`

Names are the `title` of each module in `repo/modules/registry.json` (the module's
own JSON in `repo/modules/` carries the same or a longer title where they differ).

| Route | On-screen name |
|---|---|
| `#/module/people` | People |
| `#/module/links` | Links |
| `#/module/resources` | Resources |
| `#/module/report` | Report a Concern |
| `#/module/style-guide` | Brand & Style Guide |
| `#/module/skills-guide` | Skills Guide |
| `#/module/training` | Training & Challenges |
| `#/module/compliance` | Organizational & GSSF Compliance |
| `#/module/compliance/communications` | UNVERIFIED — sub-page of Organizational & GSSF Compliance |
| `#/module/compliance/payroll` | UNVERIFIED — sub-page of Organizational & GSSF Compliance |
| `#/module/competencies` | Listening and Leadership Competencies |
| `#/module/phishing` | Avoid Phishing |
| `#/module/workshop-guide` | Workshop Guide |
| `#/module/workshop-request` | Request a Workshop |
| `#/module/workshops-view` | View Workshops |
| `#/module/craft-nights` | View Craft Nights |
| `#/module/initiatives` | Initiatives |
| `#/module/initiatives/housing-hub` | UNVERIFIED — sub-page of Initiatives |
| `#/module/jobaids` | Quick Reference |
| `#/module/shoutouts` | Shoutouts |
| `#/module/policies` | Policies |
| `#/module/help` | Help |
| `#/module/legal` | Privacy Notice and Terms |
| `#/module/legal/a11y` | UNVERIFIED — sub-page of Privacy Notice and Terms |
| `#/module/ai-policy` | AI Use Policy |
| `#/module/spill-ai-policy` | Badger SPILL AI Policy |
| `#/module/changelog` | Version History |
| `#/module/design-system` | Design System |

### 1c. Home page panels

Labels are the card labels in `repo/modules/registry.json` (home `cards` and
`quicknav`).

- Announcements & Newsletters · Coming Up · Directorates · Resources · Shout-Outs ·
  Concerns · Instagram (cards)
- Quicknav: People · Links · Resources · Events · Concerns · Brand and Style Guide

---

## 2. Admin — `#/admin` (113 routes)

The Admin landing is organised in seven groups (`adminGroups()` in
`repo/assets/js/app.js`). Group names, exact:

| Group id | On-screen name |
|---|---|
| `people` | People |
| `training` | Training & Goals |
| `recognition` | Recognition |
| `events` | Events |
| `mail` | Mail |
| `content` | Content |
| `system` | System |

`#/admin/section/<group>` opens a group. The panes below are the 68 entries of
`ADMIN_PANES`; a pane's route is `#/admin/<pane id>` unless a deeper route is listed
in §2a. Pane titles are the exact `title:` strings from `ADMIN_PANES`.

| Pane id (route `#/admin/…`) | Group | On-screen name |
|---|---|---|
| signin | System | Sign-In Activity |
| signinsettings | System | Sign-In Settings |
| safetyexit | System | Safety Exit |
| backup | System | Restore Points and Downloads |
| health | System | Health |
| setup | System | Setup |
| yearsetup | System | Start of Year |
| concernuse | System | Advisor |
| reports | System | Issue Reports |
| problems | System | Problem Reports |
| editlog | System | Change History |
| changelog | System | Version History |
| people | People | People |
| import | People | Import |
| addperson | People | Add People |
| invites | People | Pending Invites |
| exitsurveys | People | Exit Surveys |
| records | People | Records Requests |
| orgchart | People | Org Chart |
| hiring | People | Hiring |
| onboarding | People | Onboarding |
| webforms | People | Website Forms |
| formsync | People | Form Sync |
| choices | People | Dropdown Options |
| training | Training & Goals | Training Items |
| trainingrecords | Training & Goals | Training Records |
| trainingpages | Training & Goals | Training Pages |
| goalprogress | Training & Goals | Goals Progress |
| goals | Training & Goals | Add Goals |
| person | Training & Goals | Individual Account |
| announce | Content | Announcements & Newsletters |
| links | Content | Link Addresses |
| alumni | Content | Alumni |
| legal | Content | Website Legal Documents |
| contacts | Content | People Finder |
| resuse | Content | Resource Use |
| resources | Content | Resources |
| suggestions | Content | Resource Suggestions |
| wallnotes | Content | Wall of Support |
| notice | Content | Privacy Notice and Terms |
| textsearch | Content | Search All Text |
| projects | Content | Project Dashboard |
| events | Events | Manage Events |
| eventweekly | Events | Weekly Meetings |
| eventpsg | Events | Peer Support Groups |
| eventtypes | Events | Event Types |
| eventroles | Events | Event Roles |
| eventrooms | Events | Event Rooms |
| eventsfile | Events | Bulk Add / Change |
| eventsettings | Events | Card and Calendar Settings |
| volsignups | Events | Volunteers |
| eventsetup | Events | Event Setup |
| volpresets | Events | Signup Presets |
| volrecords | Events | Volunteer Records |
| volmail | Events | Volunteer Email |
| mail | Mail | Mail |
| mailactivity | Mail | Email Activity |
| mailsettings | Mail | Email Settings |
| mailtemplates | Mail | Email Templates |
| reminders | Mail | Email Reminders |
| reportalerts | Mail | Report and Problem Alerts |
| opens | Mail | Email Opens |
| rewards | Recognition | Features |
| rwpoints | Recognition | Points & Economy |
| rwbadges | Recognition | Badges & Styles |
| rwchallenges | Recognition | Challenges |
| rwcompass | Recognition | Badger Compass |
| rwhistory | Recognition | History |

### 2a. Deeper Admin routes in the route list

These routes exist in `gates/routes.json` under the panes above. Their own on-screen
names are UNVERIFIED unless a pane title above covers them.

- People: `#/admin/addperson/form` (a variant of Add People),
  `#/admin/person/<email>` and its sub-pages
  `#/admin/person/<email>/signin`, `/access`, `/training`, `/goals`;
  `#/admin/hiring/settings/<id>`, `#/admin/hiring/staff-application`,
  `#/admin/hiring/volunteer-application`, `#/admin/hiring/recommendation-letter`.
- Backup: `#/admin/backup/downloads`, `#/admin/backup/points`,
  `#/admin/backup/restore`, `#/admin/backup/usage`.
- Health: `#/admin/health/mail`.
- Notice: `#/admin/notice/agreement`, `#/admin/notice/wording`.
- Announce: `#/admin/announce/newsletters`.
- Webforms: `#/admin/webforms/all`, `#/admin/webforms/permissions`,
  `#/admin/webforms/wording`, `#/admin/webforms/wording/workshop-request`, and one
  route per form (`workshop-request`, `program-request`, `programming-feedback`,
  `resource-request`, `referral-card-survey`, `email-list`).
- Resources: `#/admin/resources/list`, `#/admin/resources/edit/<id>`,
  `#/admin/resources/public`, `#/admin/resources/spill`, `#/admin/resources/kb`,
  `#/admin/resources/outbound`.
- Recognition: `#/admin/rewards/amounts`, `#/admin/rwpoints/award`,
  `#/admin/rwpoints/backfill`, `#/admin/rwpoints/backpay`, `#/admin/rwbadges/award`.
- Mail: `#/admin/mail/email`, `#/admin/mail/invites`, `#/admin/mail/senders`,
  `#/admin/volmail/setup` (under Volunteer Email).
- Not in the route list: `#/admin/trainingcontent` appears as a route string in
  `app.js` but is not in `gates/routes.json` and has no pane in `ADMIN_PANES` —
  its existence as a page and its name are both UNVERIFIED.
- Retired but still routed: `#/admin/permissions` — the Permissions pane was deleted
  (ruling recorded in `app.js` at the pane table); the route redirects to
  `#/admin/people`. It is not a page and must not be named as one.

---

## 3. Standalone pages outside the app shell

| File | What it is | On-screen name |
|---|---|---|
| `repo/index.html` | The app shell / sign-in door | UNVERIFIED |
| `repo/application-status.html` | Application status page | UNVERIFIED |
| `repo/exit-survey.html` | Exit survey page | UNVERIFIED |
| `repo/form-file.html` | Form file page | UNVERIFIED |

---

## Counts (seed, 7 December 2026)

- Routes in `gates/routes.json`: **174** (61 member-facing, 113 under `#/admin`).
- Named entries in this map: 61 member routes (28 module pages and 6 area pages
  inside that count), 7 Admin groups, 68 Admin panes, 7 Home cards and 6 quicknav
  labels, 4 standalone pages. Rows carrying an UNVERIFIED name: 27.
