# Site-page rendered proof — baselines + overflow check

The gallery suite (`tests/gallery.spec.mjs`) proves the kit's components.
This rig proves a **consumer site's pages**: every page rendered at desktop
(1280×900) and phone (390×844) widths, compared against a stored visual
baseline, and mechanically checked for overflow at both widths. It exists
because the faults of 9 Dec 2026 — the kit editor demo rendering with text
spilling out of its panel, and a shareable pay link overflowing its card at
phone width — were both found by a person's eye, on pages no baseline
covered.

## What a consumer site carries

One file in the site folder: `site-pages.json` — the site's name and its
page list.

```json
{ "site": "badger-gather", "pages": ["index.html", "plans.html"] }
```

The page list is the site's public pages, the same list its load/axe spec
uses. A page not in the manifest has no rendered proof; adding a page to
the site means adding it here.

## Run it (the site's own test pass)

From the kit's `tests/` folder, with the site folder under test named
explicitly — the rig serves that folder, never a copy:

```
KIT_SITE_ROOT=/path/to/the/site \
KIT_SITE_PAGES_MANIFEST=/path/to/the/site/site-pages.json \
npx playwright test -c site-pages/site-pages.config.mjs
```

Four tests per page: visual baseline (desktop), visual baseline (mobile),
no overflow (desktop), no overflow (mobile).

## The overflow check

`overflow.mjs` walks every rendered element and reports, with the element
named (tag, id, classes, first words) and the amount in pixels:

- **viewport** — an element extends past the viewport's edge;
- **container** — an in-flow element extends past its parent element's box;
- **clipped** — an element with overflow hidden/clip holds content wider
  than its box, so the content is cut off;
- **page** — the page itself is wider than the viewport.

Content inside a horizontally scrolling ancestor is wide by design and is
not reported; positioned (absolute/fixed) elements answer to the viewport
rule only. Elements hidden with the visually-hidden pattern (clip-path
inset(50%)/inset(100%) — e.g. a comparison table's header row, restacked
and repeated as labels at phone widths) are not rendered for sighted
layout and are not reported. A finding is a report in the test output — gates report, they
never block (kit rule L-12) — but a site handover names its findings or
their fixes; it does not ship them silently.

## Baselines

Baseline governance is the gallery's (tests/README.md), unchanged:

- A page's first accepted render becomes its baseline. Accept one by
  running with `--update-snapshots`, reviewing the images **as images**,
  and committing them in a commit whose message names the visual state
  accepted. Never update a baseline to make a failing test pass.
- Baselines are generated only in the pinned environment (this machine's
  Playwright Chromium); a baseline from another platform must not be
  committed.
- When a later build deliberately changes a page, that build re-accepts
  the page's baselines in its own commit, naming the change.

Badger Gather is the first consumer: its baselines were taken from the
production renders (assembly tip `67cd4fb`, 9 Dec 2026), so the rig starts
green on what is actually live, and the builds now landing re-accept the
pages they deliberately change.

## Gate evidence

For a site this rig covers, QUALITY-GATES #5's evidence is this rig's run
(page baselines + overflow findings), attached to the handover. The
builder's visual self-review note no longer stands as the evidence for a
covered page; it still covers anything the rig does not render.
