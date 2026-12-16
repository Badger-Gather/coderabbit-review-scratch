# 13 — Design system

His §12. The question is whether the intranet reads as the same visual language as Badger Supports' materials, or as a generic dashboard with the colours applied afterward.

## The verdict: it reads as its own language, not a generic dashboard
From the shots (`shots/`, read) and the walk: the site has a coherent, hand-built identity — cream page ground with the approved dot texture (`docs/DECISIONS.md` 14 Aug), white cards, the Baloo 2 display face (a deliberate More Sugar stand-in), Caveat for the hand-written notes, campus line-art icons drawn to one 24×24/2px spec, ownership colour per directorate, the sticky-note shoutouts, the photo bands bleeding to the page edge. This is **not** a Bootstrap-with-red-swapped-in dashboard; it is closer to the organisation's own graphics than most intranets get. That is the thing to preserve.

## Where the system is not yet a system

| Dimension | Finding |
|---|---|
| Typography | Baloo 2 display, Montserrat 400/600/700/800 body, Caveat hand — self-hosted, `swap`. The brand guide names **More Sugar** (headline) and **Montserrat** (body); Baloo 2 is the ruled stand-in. The Skills Guide names Montserrat directly in 23 `font:` shorthands (twelve distinct), an island. A 14-px sentence floor with two legacy sizes below it. **Coherent, with the Skills Guide as a deliberate island.** |
| Colour | Brand (red/cream/charcoal) vs status (done-green) vs ownership (seven team pairs) vs tile tones (ten admin). `tokens.css` §3 declares seven ownership pairs; `components.css` adds `--own-training` and `--own-spill` in their own `:root` blocks; `ownClass()` mints eight keys and `.own-spill` is a ninth (L15). **DS-001:** the `--evT-*`/`--evR-*` event tokens `design-system.json` names are declared **nowhere** (confirmed by `ux3` and grep) — a parallel colour system that does not exist, so the Design System page paints nothing for them. The event colour is really ownership-based (`--own-*`); the `evT` system is vestigial. |
| Backgrounds | Cream page, white cards, the five-page wash, the band. His §12 asks whether disciplined red/green/blue/neutral/white sections would improve hierarchy over mostly-white. The area pages already do this (each directorate's tint), and it works; the member-facing content pages (help, jobaids, resources) are mostly white cards. **Opportunity, not defect:** a restrained per-section ground (the admin tones already prove the mechanism) would lift hierarchy — but every coloured ground must clear contrast (A11Y-001 is exactly that failing on the one blue tint), so the rule is "tint the ground, keep the ink dark enough", which the events blue tint currently breaks. |
| Borders | Two hairline tokens with **different** values (`--line #E8E0D4`, `--hairline #E6DDD0`) beside a comment saying "one border colour" (DS-002 / L16). |
| Buttons | `.btn` styled in five sheets (L17); the quick slider `.sw` defined twice with the legacy pair winning (a plain checkbox on every page, per `docs/WORK.md`). |
| Icons | Two independent sets: the **38**-symbol sprite (counted this run; `design-system.json` says 31, DS-002) and the 30-icon `EDIT_ICONS`. |
| Components | Duplicate base declarations across sheets: `.card` (four sheets), `.btn` (five), `.chip` (twice in `components.css`), `.vh`×3 + `.sr-only`, `.skip-link`×2, `.msg-error`/`.msg-ok`×2, `.form-error`×2 (L17). No shared table component (ruled out deliberately — rows only). 249 hex literals outside `tokens.css`. |
| Photography | Policy in the Skills Guide; hero photos on the bands; the 488 text-over-photo contrast samples (`07`) are the unmeasured risk. |

## The real defect vs the real opportunity
- **Defect (DS-001):** the `--evT-*`/`--evR-*` tokens are named in the design doc and declared nowhere — the design system's own documentation is ahead of its CSS. Either declare them or delete them and lean on `--own-*`.
- **Debt (L15/L16/L17, DS-002):** the tokens are split across five `:root` blocks in two files, two hairlines disagree, and 249 hex literals live outside the token file — the same two-design-system split the whole front end has. This is the thing to consolidate as `intranet.css` is deleted page by page.
- **Opportunity (his §12):** disciplined coloured section grounds would improve hierarchy — the area pages and admin tones already prove it — **provided** every coloured ground is contrast-checked (the events blue tint failing at 3.5:1 is the cautionary case). The theme editor's save-time AA contrast check (`themeContrastCheck`) is exactly the right mechanism and should govern any new ground colour.

## Where the design system should provide reusable tokens/components
Tokens as the single source (fold the five `:root` blocks into `tokens.css` and delete the strays); one `.btn`, one `.card`, one `.chip`, one hairline; a shared list/table-of-rows component for the heavy panes (`10`/`08`); one icon set. The Skills Guide **island should stay an island** (its own token set, scoped) — that is a deliberate, sound boundary, not debt.

## Register rows
DS-001, DS-002; cross-refs A11Y-001 (contrast), L15/L16/L17. KEEP: the identity itself (Baloo 2 / Caveat / campus icons / dot ground / ownership colour / photo bands), the theme editor's AA guard.
