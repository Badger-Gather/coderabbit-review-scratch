# icons-lucide — the kit's functional icon library (vendored)

Individual SVG icons from **Lucide** (https://lucide.dev ·
https://github.com/lucide-icons/lucide), vendored into the kit so sites
own their copies — no runtime dependency, no CDN, no webfont, no package
install. Sites copy the files they use via the kit's normal vendoring,
like tokens and components.

- **Version pinned: Lucide 1.87.0** (published 2026-12-03).
- **Source of each file:** `icons/<name>.svg` in the lucide-icons/lucide
  repo at tag `1.87.0`, downloaded unmodified.
- **Downloaded:** 3 December 2026. 36 icons (list below).

## Licence

Lucide is licensed under the **ISC License** (© Lucide Icons and
Contributors). A named subset of icons — including several in this folder
(arrow-right, calendar, check, chevrons, clock, download, external-link,
info, link, log-in, minus, plus, search, trash, x, and others) — is
derived from the Feather project and is under the **MIT License**
(© 2013–present Cole Bemis).

Both licences permit commercial use, modification and distribution. Both
carry one condition: the copyright and permission notices must appear in
all copies. **The full licence text for both is `LICENSE.txt` in this
folder — it must travel with these files wherever they are vendored.**
No attribution in page UI is required.

Full evaluation of Lucide against Phosphor Icons and Tabler Icons:
`research/ICON-EVALUATION.md`.

## The rule

**Functional icons only.** These icons are interface furniture —
navigation, forms, status, arrows, media controls, admin. Illustrations,
mascots and product artwork are a separate concern: they live in
`assets/icons.svg` (the products' hand-drawn character sprite) and
`assets/illustrations/`, in the products' own hand. Do not use this
library to illustrate, and do not hand-draw new functional icons.

## The icons (36)

Navigation & interface: `menu`, `x`, `search`, `house`, `globe`,
`external-link`, `link`
Arrows & carets: `arrow-right`, `arrow-up-right`, `chevron-down`,
`chevron-right`
Forms & actions: `check`, `plus`, `minus`, `pencil`, `eye`, `eye-off`,
`download`, `trash`, `refresh-cw`, `log-in`
Content & contact: `calendar`, `clock`, `map-pin`, `mail`, `phone`,
`user`, `users`, `file-text`, `image`, `eighth-notes`
Status & admin: `settings`, `heart`, `star`, `info`,
`circle-exclamation-point`

Naming notes (Lucide 1.87.0 current names): `house` is the home icon,
`circle-exclamation-point` is the alert-circle icon, `eighth-notes` is
the music icon, `pencil` is the edit icon, `refresh-cw` is the refresh
icon. Older names for these do not exist as files at this version.

## Using an icon

Each file is a complete standalone SVG: 24×24 viewBox, `fill="none"`,
`stroke="currentColor"`, 2px stroke, round caps and joins. Keep it
as-is. Set colour and size where it is used:

```html
<img src="kit/assets/icons-lucide/search.svg" alt="" width="20" height="20">
```

or inline the file's contents where the component pattern calls for an
inline SVG, keeping the `stroke="currentColor"` so the icon takes the
component's text colour. Meaningful icons get real alt text or an
accessible name; decorative ones get `alt=""` / `aria-hidden="true"`
(see `assets/README.md`, rule 4).

House rule (all products): an icon animation plays only on click, and a
click plays only the single icon nearest it.

## Adding an icon

1. Find the icon's current name at https://lucide.dev/icons/ (names are
   kebab-case file names).
2. Download it from the **pinned version**, not from `main`:

   ```sh
   curl -fsSL "https://raw.githubusercontent.com/lucide-icons/lucide/1.87.0/icons/<name>.svg" \
     -o assets/icons-lucide/<name>.svg
   ```

3. Verify the file starts with `<svg` and uses `stroke="currentColor"`;
   keep it unmodified.
4. Add its name to the list above, in the matching group.

To upgrade the whole set to a newer Lucide release instead: download
every listed icon at the new tag, check every file still exists under
the same name (Lucide renames icons and keeps no alias files — the
1.87.0 renames above are the standing example), replace `LICENSE.txt`
with the new tag's `LICENSE` file, and update the pinned version in
this README and in `research/ICON-EVALUATION.md` in the same change.
