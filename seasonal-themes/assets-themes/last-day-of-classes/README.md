# Last Day of Classes — a declared slot, not a built theme

Registered in `../season.js` as `built: false`, with its intended window recorded in
`SCHEDULE` as **set from the academic calendar**. Nothing here loads and `ACTIVE_THEME = "last-day-of-classes"`
falls back to `default` with a console warning until this folder has real files in it.

## The point of an empty folder

So that the next person does not write a second engine.

Everything a season needs already exists in `../season.js` and `../season.css`, shared:
the registry, the single flag, the three hosts, the placement engine with its text-collision
guard, the surprise scheduler with its cooldowns and its caps, the pause control, the
member's off switch, and complete teardown. None of that is Halloween's. Halloween is the
four files in `../halloween/` and nothing else.

## To build this one

Copy the shape, not the content:

| File | What goes in it |
|---|---|
| `tokens.css` | seasonal values, scoped to `:root[data-season="last-day-of-classes"]`, every one DERIVED from `--line` / `--cream` / `--charcoal` or from an existing hue by raising its lightness. Never a seventh ownership hue. |
| `theme.css` | placement transforms. Every selector starts `.sn-`. Zero site selectors. |
| `motion.css` | keyframes, every one inside `:root[data-season-motion="on"]`, animating `transform` and `opacity` only. |
| `art.js` | inline SVG strings, no fetched files, colour from `var(--sn-*)`, no `id` and no `<title>`. |
| `config.js` | the decoration rules, the surprises with their `fits` predicates, and the limits. Data, not machinery. |

Then flip `built: false` to `true` in the registry. Read `../halloween/config.js` first —
it is the worked example, and its comments record which placements were wrong on the
rendered page and why.
