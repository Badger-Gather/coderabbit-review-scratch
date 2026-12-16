# modules/ — the site's content

Each file here is the content of one screen. Code lives in `assets/js/`; nothing in this
folder is executable, and none of it needs a developer to change.

## Start with registry.json

It is the site map. Every module the site knows about has an entry:

```json
{ "id": "resources", "area": "wellness", "title": "Resources",
  "desc": "One line for the tile.", "type": "resources", "status": "live",
  "data": "modules/resources.json" }
```

- **id** — used in the URL (`#/module/resources`) and as the key for progress records.
  Changing it orphans anyone's saved progress, so don't.
- **area** — which directorate page it appears under. Must match an entry in `areas`.
- **type** — decides which renderer runs:
  `track` a multi-module training · `training` a checklist of items ·
  `links` a link directory · `skills` the Skills Guide · `external` a link out, no page ·
  `soon` a tile that says it is coming.
- **status** — `live` or `soon`. A `soon` tile is visible but not clickable.
- **data** — the file below. Omit it for `external` and `soon`.

Add an entry plus a data file and the tile, the second-level nav, the search index and the
admin columns all follow. Nothing else needs editing.

## Events is not in here

Events is a top-level nav tab rather than a registry module — a deliberate exception to the
hub-and-spoke rule, made 27 July 2026. The consequence is that it gets none of the things a
registry entry gets for free: no tile, no second-level nav, no search entry, no admin column.
Those are wired by hand in `app.js`, so if you add something to Events, check whether search
needs it too. Its content is not a JSON file either — events are held by the server (the
versioned `events` store in `netlify/actions/events.mjs`), and the two taxonomies are held
in the site's key-value store (`event_types` and `event_tags`), because directors edit both
from the panel rather than from the repo. Corrected 10 December 2026 — this paragraph had
events living on an `Intranet Events` workbook tab and the taxonomies in the Apps Script
backend's own storage; that backend was retired on 30 July 2026.

## The rule on training text

`compliance.json` holds someone else's writing, transcribed. **Do not reword it** — not to
fix a typo, not to tighten a sentence, not to split a paragraph. The site's job is to
present it well, not to edit it. If something in it is wrong, that is a conversation with
the author, not a change here.

Two things follow from that:

- **No slide numbers, and no "the deck".** This site is where the training lives now.
  Pointing at the internal file sends someone to a document they may not have and cannot
  know is current. `node rules.mjs` fails if one appears.
- **Placeholders stay, marked.** A section still being written carries
  `"unfinished": true` and says so on the page.

## What each file is

| File | Holds |
|---|---|
| `registry.json` | the site map: areas and modules |
| `compliance.json` | the eight-module compliance track, its sections and its checks |
| `skills-guide.json` | the Canva skills guide: lessons, steps, images |
| `training.json` | the requirement definitions and their presets |
| `resources.json` | every resource, one flat list with a need-and-criteria filter over it. Only the crisis strip is still a sticky note. Rebuilt from Wellness & Support's workbook by `scripts/import_resources.py`; a saved copy from the admin pane wins over this file |
| `contacts.json` | who to reach out to. Editable in the admin panel, which overrides this file |
| `links.json` | the links directory |
| `report.json` | the three routes for raising something |
| `jobaids.json` | procedures from the training, as quick reference cards |
| `legal.json` | the privacy notice and the terms of use |
| `changelog.json` | one entry per release, including what is still open |
| `shoutouts.json` | seed content for the shoutout wall |
| `initiatives.json` | the six public initiatives, transcribed from badgersupports.org |
| `link-registry.json` | every URL the site uses, once. Data, not a module — nothing routes to it |

## Cross-listing a module under two directorates

`area` is one directorate. A module owned by two adds `alsoIn`, an array of the other area
ids — `initiatives` is `area: "programs"` with `alsoIn: ["executive"]`, so it appears on both
area pages and in both area sub-navs. `area` is deliberately still a single field: making it
an array would have touched every reader of it.

**Appearing twice is not counting twice.** The count badge on an area card reads `m.area`
only, so a cross-listed module's outstanding items are counted in its primary area and
nowhere else. Two items must never read as four across the row.

## An area's own cards and sections

Not a module and not in this folder. Each directorate's cards and sections live in the
site's key-value store under `area_content`, keyed by area id, and are edited on the area
page itself (**Edit this page**) rather than in the admin panel. Writing goes through the
`adminSaveArea` action in `netlify/actions/content.mjs` — a director writes their own
area, a super writes any — whose `area` tier is the first place directorate scoping is
enforced on the server rather than described in the client. Corrected 10 December 2026 —
this paragraph had the cards in Apps Script Script Properties, written through `withArea_`
in `Code.gs`; that backend was retired on 30 July 2026.

The colour band reuses the four sticky tints, now tokens (`--tint-rose` and friends) so the
same value is not written in two stylesheets. It is decoration: no new colour channel, and the
card's title carries the meaning.

## Transcribed modules

`initiatives.json` and the compliance track hold words this build did not write. Their
rendered content carries `data-nostamp`, so the edit layer cannot reach it: an override here
would let the intranet and the public site tell a student two different things about the same
initiative. When the source changes, the file is re-transcribed and its provenance line moves.

### The `own` flag

One exception, made 9 August 2026 for one sentence. A `body` entry in `initiatives.json` may be
an object — `{"id": "pickup", "text": "…", "own": true}` — instead of a plain string. `own: true`
means this sentence is Badger Supports' own wording, not a transcription, and an admin may
reword it on the live site rather than waiting on the next re-transcription. The stamp this
gives the edit layer is `init:<item.id>:<entry.id>` (today, `init:ribbons:pickup`), named off
the entry's own id so reordering the array never re-points it at the wrong sentence.

**Before you re-transcribe an `own` entry, check its current live wording first** — an admin may
have already reworded it, and overwriting `text` here without checking discards that wording
silently. `id` and `own` survive a re-transcription unchanged; only `text` is yours to update,
and only after you have looked.

## Editing a module's checks

A module's `quiz` is three questions, four options each, `a` is the index of the right one.
Every question is a situation someone will actually hit — never "put these eleven clicks in
order", which is sequence recall and teaches nothing. `why` explains both outcomes and
`src` names where on this site the answer comes from.

## After editing

Refold the preview and run the gates from the folder above the repo:

```
python3 badger-intranet-framework/scripts/fold_preview.py intranet-repo out.html
node verify_v8.mjs && node ux3.mjs && node spacing.mjs && node rules.mjs
```
