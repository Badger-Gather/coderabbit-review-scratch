# 08 — Responsive and cross-device

Method: `scripts/walk.mjs` drove every address at **1280 and 390** (full walk, `logs/walk-0844.txt`), and a reflow pass at **320** on the six heaviest/longest screens (`logs/walk-320-0845.txt`), signed in as a director, in Chromium with the clock and `Math.random` pinned. Screenshots of the ten worst offenders at 1280 are in `shots/` (read). The gate `ux3` also asserts reflow at 320 (its 320 findings are folded in).

## What the walk establishes

- **Every address paints at every width.** 154/154 route×width pairs painted own visible text at 1280+390; 6/6 at 320. No blank screens, no horizontal-scroll blowout reported by the sweep, **zero console errors** at any width.
- **One `h1` per address at every width** (except `skills-guide=0`, A11Y-002 — a heading defect, not a responsive one).
- **The same three contrast tuples fail at all three widths** (A11Y-001) — nothing degrades *further* on a narrow screen; the failure is the token pairing, not the layout.

## Breakpoints and the widths that are not named

- `tokens.css` names four breakpoints; `components.css` also uses **400, 560, 700, 760**; `intranet.css` uses **36 distinct media widths** (measured, MAINT). So the responsive system is not one scale — it is the new component layer's four-ish plus the legacy sheet's thirty-six, which is the same two-design-systems split the whole front end has (see `13`, `11`). A change at one width can be governed by a rule in either sheet, and which wins is source-order (`intranet.css` last).
- The named breakpoints (400/560/700/760) mean 390 and 320 both fall under the smallest tier, so the phone layout is exercised by the walk; the tablet range (700–1024) is between rules and is the least-tested band by the rig (the gate walks 1280 and 390, not 768/1024).

## Findings

- **RESP-001 (P3, Inspected):** the tablet band (768–1024) is covered by no gate width and by `intranet.css`'s many media widths; the walk added 768 is **not** in this run (widths 1280/390/320) — a gap I am naming rather than papering over. The screens most likely to be awkward there are the two-column area pages and the admin roster/links tables (which scroll). **Owed:** a 768/1024 pass. Recorded as an unresolved verification item.
- **RESP-002 (P2, Inspected → the heavy screens):** DOM size, not width, is the real cross-device risk. `#/admin/links` is **2325 nodes / 567 focus stops**, `#/admin/people` 1104, `#/module/design-system` 981, `#/admin/notice` 1008, `#/module/skills-guide` 3423 (`walk-data`). On a low-end phone these are the screens that will feel heavy; `.table-scroll` exists (`intranet.css`) for wide tables but the roster/links panes render every row. See `10` (PERF) — this is the same finding from the performance side.
- **The "More" menu** collapses nav items by `rank` when the row is too narrow (`shell.js:weigh`) — a real responsive mechanism, and the walk saw the header render at 390/320 without overflow. **KEEP.**
- **`#/module/legal` is ~20 screens** (18,504px, `skeleton-exemptions.json`) at any width — long, but it is a legal document and the jump list at the top is the mitigation. Not a defect; noted for the IA report (`06`) as a candidate to split.
- **Tables → rows.** The design ruled the table gone for good (`docs/DECISIONS.md`), so the roster and links render as rows; at 320 they stack (the walk saw `#/admin/people` paint at 320 with 1104 nodes). The risk there is length, not overflow.

## Cross-device beyond width
- **Print:** eight `media="print" onload` stylesheets load non-blocking; a print stylesheet exists. Not driven this run (owed — the handchecks rig captures print as a picture with no assertion).
- **Evening tint:** clock-driven on the sign-in screen only; the walk pinned the clock at 14:00 so the tint is off in every shot — behaviour confirmed by reading (`app.js:paintEvening`), not by a night shot.
- **Reduced motion:** the walk ran in a `reducedMotion: "reduce"` context and nothing broke; the CSS declares `prefers-reduced-motion` blocks. A manual visual check is owed (`07`).

## Register rows
RESP-001, RESP-002 (open); cross-refs A11Y-001, PERF (`10`). Unresolved verification item carried to `00`: a 768/1024 tablet pass and a print pass.
