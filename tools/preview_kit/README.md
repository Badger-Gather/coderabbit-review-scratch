# Preview kit

A starting point for a design preview that can't drift from the live intranet's
CSS and edit layer — because the failures that caused rework were mechanical,
not judgment calls, so a mechanical check catches them before Nicholas sees them.

## Start a preview

1. Copy `preview-shell.html` to the package root, beside `repo/`, and rename it.
2. Fill in the GROUNDING comment at the top before drawing anything — routes,
   backend actions, existing components, ids, and the existing `data-edit`
   keys on any string you're replacing.
3. Draw inside `#pk-stage`, below the `PK:CONTENT-BOUNDARY` comment. Nothing
   past that comment may use a `pk-` class — that chrome is toolbar-only and
   gets deleted wholesale at port time.
4. Use the toolbar to check widths (320/390/768/1280/full), the A/B/C option
   switch, and reduced motion as their own case before sending it anywhere.
5. Check it: `python3 tools/preview_check.py your-preview-name.html`

## What the checker catches

1. **Redefined token (P0)** — a custom property you declared that already
   exists in `tokens.css` (or any repo CSS `:root` block) at a different
   value. The `--ok` bug: two previews, two hex values, one name.
2. **Undeclared property (P0)** — `var(--x)` where `--x` is declared nowhere,
   in the preview or in repo CSS. The `--acc-t` bug: reads a property that
   resolves to nothing — the same class of bug that made a step-dot rail
   invisible inside a dialog.
3. **Duplicate id / un-namespaced id** — an id used twice, or under 3
   characters, or with no hyphen. `id="ok"` is a collision waiting to happen.
4. **Edit key collision** — a `data-edit`/`data-cms` key that doesn't fit
   `screen:section:field`, or that already belongs to a different screen in
   production. The copy index is one flat namespace across the whole site.
5. **Block pairing** — `data-block` with no `data-block-list` ancestor, or a
   `data-block-list` with no `data-block` child. The edit layer refuses to
   save a reorder in that state, at edit time, not build time.
6. **Hardcoded colour** — a hex literal that matches a `tokens.css` value.
   Use the token; a literal never hears about a retune.
7. **Harness leak** — a `pk-` class used past the boundary comment, or any
   inline `style=""` anywhere.

Checks 1 and 2 are P0: do not send the preview for porting until they're
clear. The rest are real, but a judgment call on timing.

## Run it

```
python3 tools/preview_check.py <preview.html> [--repo repo]
```

Exits 0 always. Read the output — it ends with a count line and a verdict
line. No findings does not mean no port review; it means no mechanical one.
