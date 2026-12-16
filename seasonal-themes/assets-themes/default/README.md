# `default` — and it is empty on purpose

**This folder has no stylesheet, no script, no assets, and it never will.**

"Default" on this site does not mean *a theme called default*. It means **no seasonal
layer at all**. When `ACTIVE_THEME` is `"default"`:

- `season.js` returns from `boot()` before it loads anything
- not one seasonal byte is fetched — no stylesheet, no art, no config
- no host is created, no attribute is written to `<html>`, no listener is registered
- the intranet is byte-for-byte the site described by `../original/BASELINE.md`

A `default/theme.css` would break that. The moment the normal experience is expressed as
a *theme* rather than as the *absence* of one, "back to normal" stops meaning "nothing
runs" and starts meaning "a different thing runs" — and the difference between those two
is every seasonal-residue bug there has ever been.

## So what is here

This file, and the registry entry in `../season.js`:

```js
"default": {
  id: "default", label: "Default", built: true, dir: null, css: [], js: [],
  note: "The intranet as designed. No seasonal bytes are loaded at all."
}
```

`dir: null` is the load-bearing part. There is no directory to load from.

## Checking the claim

```bash
node repo/assets/themes/original/verify-baseline.mjs repo
```

If that reports every design-system file unchanged, then default really is the original,
and a season really is only a layer over it.
