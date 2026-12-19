# Ratio & layout audit — the combined homepage, measured against the products

4 December 2026. Method: the combined homepage (`study-final/index.html`)
rendered locally in Playwright at 1440×900 and 390×844; geometry read from
the live DOM. The three product homepages measured from the discovery
renders in `~/workspace/badger-gather/kit-discovery/shots/` (1280 px wide
full-page captures; first viewport = the first 800 px of image height,
the 900 px viewport at that scale), with pixel-class shares (brand-red /
other colour / paper / ink) sampled on a grid, and band structure read from
the renders. Pixel shares are area estimates, ±3 points. This audit
measures proportion and layout only; composition, identity, and copy were
not in scope.

## 1. First viewport (desktop)

| Measure | Gather (study-final) | Public | SPILL (public home) | Connect (unit home) |
|---|---|---|---|---|
| Paper / empty ground share | **83%** | 28% | 92%* | 93%* |
| Brand field + colour + photo share | 10% (4 red, 6 colour) | **59%** (47 red field, 12 photo/colour) | ~6% | ~6% |
| First visual mass | Connect admin exhibit, right half, from y≈118 | The red hero field itself, full width from y≈145 | One centred interactive panel (the form), ~55% of width | Dense panel grid, full width |
| Hero content that is the page's OWN identity | Wordmark, red second heading line, two buttons only — **all imagery is borrowed product screens** | Name in poster type + its own photography | Its own form — the product is the hero | Its own interface |
| Verdict | **Diverges — fault.** Public fills its first viewport with its own field; SPILL and Connect fill theirs with their own working object. Gather fills 5/6 of its first viewport with empty ground and borrows all of its visual mass. | | | |

\* SPILL's and Connect's high paper shares are not emptiness: their first
viewports are occupied by a single dense working object (form panel;
panel grid). Gather's hero scene occupies the right ~47% only, and its
exhibits end at y≈609 of 900.

## 2. Whole page — section heights (Gather, desktop, total 3,942 px = 4.4 viewports)

| Section | Height | % of page | Contained / open | Image share of section area | Words |
|---|---|---|---|---|---|
| Header | 63 | 1.6% | — | — | — |
| Hero | 535 | 13.6% | open | 41.0% | 49 |
| Board | 679 | 17.2% | contained (board) | 42.1% | 6 |
| Showcase | 630 | 16.0% | contained (panel) | 16.9% | 150 |
| How it works | 750 | 19.0% | open | **0%** | 244 |
| Plans | 466 | 11.8% | contained (panel) | **0%** | 85 |
| Pay-an-invoice band | 147 | 3.7% | open | 0% | ~20 |
| Closing ask | 247 | 6.3% | open | 0% | 29 |
| Footer | 409 | 10.4% | colour field | 0% | — |

Rhythm: 535 / 679 / 630 / **750 / 466** / 247 — long-short alternation
holds through the showcase, then the two longest text sections sit
adjacent. Public's page (6,090 px at 1280 wide ≈ 5,410 at this scale)
alternates colour field and paper bands the whole way down (red hero →
paper panels → colour sections → red footer); no two adjacent bands share
a register. **Verdict: diverges in the back half — fault (see §5).**

## 3. Width discipline

| Measure | Gather | Public | Verdict |
|---|---|---|---|
| Main content width | 1,152 px = 80% of viewport (one axis, left edge x=144) | ~80% | Matches |
| Board width | ~1,408 px = 98% (second axis, near-full-bleed) | Hero field ~94% | Matches — one deliberate wide element, as Public's hero field |
| Distinct left edges | 2 (content axis + board) | 2 (content + hero field) | Matches |
| Board exhibit widths | 504 / 357 / 355 px = 44% / 31% / 31% of content width | Hero photo circles ≈ 45% / 38% / 38% of hero width | Widths match practice |
| Board exhibit HEIGHTS | **432 / 250 / 295 px — tallest is 1.73× the shortest** | Circles are equal-diameter by construction | **Diverges — fault.** The pins' uneven heights leave the board's lower-right quadrant empty (the "quiet pocket" the critique named, now measured). |

## 4. Text-to-image ratio

| Section | Image area share | Reading |
|---|---|---|
| Hero | 41% | Healthy; Public's hero ≈ 45% photo within its field |
| Board | 42% | Healthy |
| Showcase | 17% | Low but the panel is an interactive object — matches Connect's tab-panel practice; not a fault |
| How + Plans + close (1,463 px, 37% of page) | **0%** | **Fault.** No product page in the set runs 1,400+ px with zero visual material; Public interleaves colour/photo bands, SPILL interleaves tinted panels, Connect is panel-dense throughout. |

Whole-page pixel shares (Gather): paper 82%, red 11% (almost all of it
the footer), colour 3%. Public whole-page: paper 46%, red 17%, colour
31%. Gather's colour is concentrated in two lumps (hero scene, footer);
Public's is distributed. **Diverges — partly fault** (distribution, not
total: a corporate page need not match 48%, but zero-colour for the
middle 37% is the measured gap).

## 5. Density — top half vs bottom half (Gather)

| Measure | Top half (0–1,971 px) | Bottom half (1,971–3,942 px) |
|---|---|---|
| Elements (headings, paragraphs, links, images, list items) per 1,000 px | 17.2 | 32.0 |
| Image area | 3 exhibits + scene (≈ 0.62 M px²) | **0** |
| Non-paper pixel share | 11% | 25% — but ~20 points of that is the footer alone; excluding the footer, **≈3%** |

Verdict: the earlier judgment "the back half is sparse" is **refuted as
element density** (the five-step list makes it the densest stretch on the
page) and **proven as visual density**: from the end of the showcase
(y=1,859) to the footer (y=3,533) there is a 1,674 px run — 42% of the
page — with no image, no colour field, and one contained panel. The
fault is proportion: the How section spends 750 px (150 px per step) on
a five-item list. Tightening its vertical rhythm and the plans/close
padding shrinks the visual desert without adding anything to it.

## 6. Type proportions

| Measure | Gather | Public | Verdict |
|---|---|---|---|
| Hero heading size / body | 64 px / 16 px = **4.0×** | ≈124 px (at 1440 scale) / 18 px ≈ **6.9×** | Diverges — Gather's heading is a section heading at hero position |
| Hero heading lines | **4** (measure 598 px) | 2 (measure ≈ 560 px at scale) | **Fault.** Four lines of display type read as a paragraph, not a masthead; Public's name takes two lines at nearly twice the size |
| Heading height share of hero | 251 / 535 = 47% | ≈ 250 / 640 ≈ 39% (at scale) | Consequence of the line count |
| Mobile hero heading | 41 px, 4 lines, hero = 872 px = **103% of the 844 viewport** — the board seam never appears in the first mobile viewport | — | **Fault (proportion).** |

## Corrections applied (proportion and layout only)

1. **Hero heading** — size 64 → 60 px and measure widened (grid columns
   0.9/1.1 → 0.98/1.02): target 3 lines.
2. **First-viewport mass** — hero top padding cut (space-6 → space-4),
   scene circles and phone scaled up ~10%, board pull increased
   (−3rem → −4rem) so the board's top edge and first pins enter the
   first viewport.
3. **Board balance** — grid columns 1.25/0.9/0.9 → 1.02/1/1 and the two
   smaller pins' top offsets equalised: target tallest:shortest height
   ratio ≤ 1.3 (from 1.73).
4. **Back-half tightening** — step-row padding space-3 → space-2,
   How and Plans bottom padding cut, closing band padding cut: target
   How ≤ 660 px and the text-only run shortened by ~150 px.
5. **Mobile hero** — heading 41 → 38 px and scene top margin cut:
   target hero ≤ 820 px so the seam note shows in the first viewport.

## 7. Before / after (re-rendered and re-measured, same method)

| Measure | Before | After | Target |
|---|---|---|---|
| Hero heading lines (desktop) | 4 | **3** (60 px, measure 651 px) | 3 ✓ |
| Board pin heights | 432 / 250 / 295 (ratio 1.73) | **353 / 282 / 333 (ratio 1.25)** | ≤1.3 ✓ |
| Board top edge / first pins in viewport 1 | board y=550, pins y=621 | **board y=503, pins y=575** — pins now visible in the first viewport | ✓ |
| How it works height | 750 px (150/step) | **646 px** | ≤660 ✓ |
| Plans height | 466 px | **434 px** | — |
| Closing ask height | 247 px | **183 px** | — |
| Text-only run (showcase end → footer) | 1,674 px (42% of page) | **1,474 px (41%)** — shorter in absolute terms; the run's share holds because the whole page shrank | partial |
| Total page height (desktop) | 3,942 px | **3,618 px (−8.2%)** | — |
| Mobile hero height | 872 px (103% of viewport) | **812 px (96%)** — hero completes inside the first viewport; board top at y=914 | ≤820 ✓ |
| First-viewport pixel shares (desktop) | paper 83% | paper 83% — **unchanged, and the audit records why**: the exhibits are themselves paper-toned product screens, so the pixel classifier cannot see the change; the geometric measures above (board and pins inside viewport 1, heading at 3 lines) are the honest evidence. Gather's first viewport still carries no colour field of its own — that is a composition property Nicholas approved in Study 3 + Study 1's hero, not a proportion fault this audit was charged to change. | noted |

What the numbers did NOT support changing: the showcase's 17% image
share (an interactive panel, matching Connect's practice), the two-axis
width discipline (matching Public), and the back half's element density
(higher than the top half's — the fault was visual, and it is reduced,
not eliminated: 41% of the page is still text-led, which is the
composition Nicholas chose; the audit's job was to stop it also being
loose, and 324 px of looseness came out).
