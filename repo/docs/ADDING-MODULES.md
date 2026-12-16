# Adding a module or training track

Modules are data: one JSON file plus one registry entry. No app code changes.

1. Create `modules/<id>.json` (shapes below). Ids are permanent — progress keys on them.
2. Add an entry to `modules/registry.json`:
   `{ "id", "area", "title", "desc", "type": "<one of the renderers below>", "status": "live|soon", "data": "modules/<id>.json" }`

   **`type` is whatever `app.js` renders, and `tools/validate_content.py` derives that list
   from the code rather than holding one.** Today: `training` · `track` · `links` ·
   `directory` · `resources` · `report` · `jobaids` · `legal` · `changelog` · `shoutouts` ·
   `initiatives` · `skills` · `external`. Adding a fourteenth means writing its renderer; the
   gate follows you. **Do not add a name to a list to make a check pass** — if the gate calls
   your type unrenderable, it is right.

   `soon` is a **status**, not a type: it renders the in-progress branch and needs `owner`.
   `external` uses `url` instead of `data`. A module may also carry `alsoIn: ["<area>"]` to
   cross-list on a second directorate's page — it appears twice and counts once.

   *(This line listed five types until 28 July 2026. There were thirteen renderers by then, so
   anyone following it would have believed `resources` was not a legal type — and the content
   gate would have disagreed with the documentation.)*
3. Rebuild the preview (or push to the repo once live). Training tracks appear automatically in member progress, Home, the admin Training card, and the CSV.

## Training module shape
```json
{ "id": "ops-training", "title": "Operations training", "intro": "One line.",
  "items": [ { "id": "keys", "title": "Office keys", "level": "Starter",
    "when": "One sentence: when you need this.",
    "steps": ["Real numbered steps."],
    "mcq": { "q": "…", "options": ["…"], "answer": 0, "explain": "…" } } ] }
```

## Links module shape
```json
{ "id": "links", "title": "Links", "note": "One line.",
  "categories": [ { "title": "Group", "links": [ { "label": "…", "short": "…", "url": "https://…" } ] } ] }
```

## Where the shapes actually are

The two examples above are the simplest two. **Every module's real shape is in
`modules/README.md`**, and the file itself is the authority — a shape written twice drifts.

New AREAS are a registry `areas[]` entry (id, title, desc, accent from the brand palette, AA-checked). Confirm accents against the style guide's color section.
