# Editor notes — the annotation layer

Notes are how the people who run a site leave word for each other — and for themselves — while the ~50 small changes a living site accumulates are worked through: *the choir photo wants replacing before term starts; check the plans wording with the treasurer; this section's screen is out of date.* A note is attached to a page, or to one section of a page, and lives in a list the whole site shares.

**Notes are annotations, not content.** A note cannot edit, hide, reorder, publish, or approve anything. It names a place (a page file, a `data-k-section` name) and carries text, a date, and a done state. That is the whole capability, and it is why notes sit safely outside the editing security boundary in `editing/README.md`: there is no path from a note to content, and none at all to security controls, payment logic, or approval states — the code-only list is unreachable because notes never write into a page.

## The store

A site's notes live with its content data, in `content/notes.json`:

```json
{ "_about": "…", "notes": [
  { "id": "n…", "page": "index.html", "section": "gather-plans",
    "text": "…", "created": "2026-12-04T…", "done": false }
] }
```

- `page` — the page's file name. `section` — a `data-k-section` name on that page, or `""` for a note about the page as a whole.
- `created` — ISO timestamp. `done` — the note has been acted on; done notes stay in the list (the record of what was picked up) until an editor clears them in the store file.
- Note text is data, never markup: surfaces render it as text.

## Where notes appear

Only inside an editing surface. Public pages never load the notes store or the notes code, and no note text is ever rendered to a visitor. The kit's demonstration editor (`editing/demo-editor/`) carries the reference surface: a Notes panel listing every note on the site (page, section, text, date, done state), an add form that targets the page being edited and the section currently selected, and a done toggle per note. In the demonstration the working copy lives in the browser's local storage, seeded from `content/notes.json` — the same relationship the demo's versions have to a real Tier 2 backend. A site with a real backend stores notes server-side behind the same authorisation as its other editing, in the same shape.

## The module

`notes.js` (`window.BGKNotes`) is the store logic the demo surface uses: `load(seed)`, `all()`, `add(page, section, text)`, `toggle(id)`. It is deliberately small and dependency-free; a Tier 2 implementation replaces its storage, not its shape.

**Do not:** render notes on a public page "temporarily"; let a note's text carry instructions the site then executes; use notes as a task system of record for anything with an owner outside the site's editors (they have no assignment, no notification, and no audit trail beyond the date).
