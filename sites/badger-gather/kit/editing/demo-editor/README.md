# demo-editor — the editing demonstration surface

A working, local demonstration of the kit's Tier 1/2 editing model over the expanded section vocabulary. The builder copies it into a site when the site's spec sets `editorDemo: true` (with `builder/templates/editor.html`), and the generated `editor.html` carries the site's section library, asset list, and page list.

## What it demonstrates

- **Sections:** add (from the site's full fragment library), remove, reorder, hide/show — addressed through the `[data-k-section]` wrappers the builder puts around every fragment.
- **Layout variants:** switch a section built with `[data-k-variant-block]` children (the heroes) between its variants; flip a split section's image side.
- **Text:** every `[data-edit-key]` text in the selected section is editable in place — the same keys the Tier 1 content source uses.
- **Images:** replace an image with another from the kit asset set (`assets/illustrations/`).
- **Branding:** switch the preview's theme stylesheet among the kit's themes.
- **Preview:** hide the editor chrome and see the page as a reader does.
- **Versions:** save the composed page to the browser's local storage and restore it. Hiding is not deleting; removal from a copy is recoverable by restore or reload.
- **Notes:** annotate a page or the selected section, read every note on the site in one list, and mark notes done (`editing/notes/` — the store is the site's `content/notes.json`; the demo's working copy is seeded from it into local storage). Notes render only in this panel, never on a page a visitor sees.

## The boundary, kept

The editor only ever addresses `[data-k-section]` wrappers and `[data-edit-key]` text inside them. It contains no code path to sign-in state, permissions, payment, or approval state, and it writes nothing to the site's files — changes live in the browser. It is a demonstration of the model in `editing/README.md`, not a production editor; a production Tier 2 surface implements `editing/EDIT-LAYER-CONTRACT.md` against the site's own backend.

Serve the site folder over http for the demonstration (`python3 -m http.server` in the site folder) — the editor fetches the page it edits, which browsers will not do from `file://`.
