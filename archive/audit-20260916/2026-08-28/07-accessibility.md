# 07 — Accessibility

**Automated vs manual, stated up front (his §13):** axe-core is **not** in `node_modules` (`npm ls`), so there is no automated WCAG engine here. The automated findings below come from two instruments run this session — the repo's own `gates/ux3.mjs` (`logs/ux3-0847.txt`) and my **own site-wide composited-contrast + heading + focus sweep** (`scripts/walk.mjs` → `logs/walk-0844.txt`, `walk-320-0845.txt`, `walk-data-*.json`), driven over 77 addresses × {1280, 390, 320}. Everything needing a real keyboard or a screen reader is in the **manual, owed** section and is not claimed as tested.

## Automated findings

### Contrast — a site-wide sweep, not just `.btn-primary`
My sweep measured every visible text node under `#view` against its **composited** background (walking up to the first opaque `background-color`, and flagging any node over a `background-image` as **unmeasurable**), at three widths, signed in as a director. Corpus: 77 addresses × 3 widths; **488 text-over-photo/gradient samples reported unmeasurable** (the hero bands, the directorate photos); of the measurable text, **exactly three distinct failing tuples**:

- **A11Y-001 (P2, Confirmed by two methods):** 14px `--muted` `rgb(92,87,85)` on the SPILL blue tint `rgb(152,186,213)` = **3.50:1** (< 4.5), on the weekly-meeting time lines ("to 7 PM", "to 6 PM", "to 6:30 PM"), at 1280/390/320. `ux3` independently reports the same `SMALL 3.50<4.5` on `#/events`. This is the only measurable contrast defect and both instruments agree on it.

`ux3` additionally reports 1.4.3 failures my sweep did **not** confirm, and the disagreement is the finding:
- **A11Y-FP-1 (false positive, recorded not scheduled):** `ux3` reports 1.07:1 on every area-page `h1` and intro `<p>`, and 1.79–2.79:1 on the compliance "Step" label. My composited sweep classified that same text as sitting over the directorate **hero photo — unmeasurable**. Per the prompt's "when a check disagrees with a screenshot, suspect the check first", `ux3` reads the declared `background-color` and is blind to the composited photo behind white text; the design puts white text over a photo with a scrim. These are not defects. (The `admin/training` "·" separators at 1.31:1 are decorative dots — also not text a user reads.) Recorded so the register is not padded and the real A11Y-001 is not lost among them.

### Accessible names — icon-only controls
- **A11Y-004 (P2, Confirmed):** `ux3` App#5 reports the Resource Finder topic-rail paging chevrons (`rf-arrow rf-arrow-l`/`-r`) as **icon-only controls with no accessible name**, on `#/resources`, `/c/…`, `/s/…` and the filtered/empty states. A screen reader announces them as nothing. Every other icon-only control on the site (search button, the pill, sort/hide controls) does carry a name — `components.button` refuses to build one without it — so this is a control that bypassed that component.

### Headings
- **A11Y-002 (P3, Confirmed):** `#/module/skills-guide` paints **no `h1`** (`walk` h1 line: `skills-guide=0`); every other of the 77 addresses has exactly one. The Skills Guide mounts its own root and leads with lower headings.

### Focus order and visibility
- **A11Y-005 (P2, Confirmed):** `ux3` 2.4.11 (Focus Not Obscured) reports the focused control **fully covered by the sticky header** on `#/home`, `#/module/compliance/payroll`, `#/admin/training` — tabbing to the wordmark / "Home" crumb lands under the sticky chrome. The site already computes `--sticky-h`; the fix is `scroll-margin-top: var(--sticky-h)` on focus targets.
- Focus-stop counts (coarse, `walk-data-*.json`): every route has a plausible number of tabbable stops (41–567; `#/admin/links` 567 is the heaviest, `#/module/skills-guide` 241). The ~19–31 "zero-box" stops per route are the sprite `<use>` elements and the closed dialogs' controls (`display:none` until opened) — instrument noise, not a finding. A true tab-order walk with a real keyboard is **owed** (manual).

### Dialogs
- **A11Y-003 (P3, Suspected):** three overlays (`#search-ov`, `#popup-ov`, `#spot-ov`) carry `role="dialog" aria-modal="true"` but are plain `<div>`s toggled by class — they never call `showModal()`, so the browser does not trap focus or mark the background `inert`. The native `<dialog>`s (`#arr-ov`, `#evc-ov`, `#pw-dlg`, `components.dialog()`) do. A keyboard/AT user can Tab out of the "modal". Manual keyboard confirmation owed.

## What the automated pass did NOT and cannot cover — manual, owed (his §13)
Listed as unresolved verification items (also in `00-progress.md`):
1. **Keyboard tab order and operability** on every route with a real keyboard — the focus-stop count is coarse; whether the order is logical and every control reachable is a person's job.
2. **Screen-reader semantics** — landmark structure, live-region announcements (the one shared `.live` region; toasts replace rather than queue, so a second toast is lost to AT), the three hand-rolled overlays' focus behaviour.
3. **200% zoom and text-scaling** reflow (measured layout at 320px width — see `08` — but not browser zoom).
4. **Reduced motion** — the walk ran with `reducedMotion: "reduce"` and nothing broke, but whether every animation actually honours the query (the admin card stagger, the walkthrough) needs a visual check; the CSS declares `prefers-reduced-motion` blocks (`intranet.css`), which is the right shape.
5. **Colour-only meaning** — ownership colour is asserted never to carry meaning alone (`training.css` "grey is a neutral, never a seventh hue"); a manual check that every status also has text/icon is owed. The event "full/open" and training "done" states do carry text/shape, from reading.
6. **Text over photos** — the 488 unmeasurable samples: whether the scrim behind white text on the hero bands is dark enough on the shipped photos is a manual read of the images, and is Nicholas's (the photos are member content, not in the audit copy).

## The instruments themselves (his §13, §19)
`ux3` is the **only** `a11y` check and it caps findings at two–three per route (its counts are floors), checks 24-px targets where the site's own rule is 44 px (L18), and — as A11Y-FP-1 shows — cannot composite a photo background. My sweep is the second method and covers the whole site, but is also blind to composited photos (it reports them as unmeasurable rather than guessing). **Neither instrument can replace a manual pass**, and this report says so rather than implying AA conformance. The `legal.json` accessibility statement claims WCAG 2.2 AA; this audit finds AA **contrast** essentially met (one real failure, A11Y-001) but keyboard/AT conformance **unverified** — the claim is slightly ahead of the evidence (see `05` and `QUEUE.md` CMP-4/CMP-5).

## Register rows
A11Y-001, A11Y-002, A11Y-003, A11Y-004, A11Y-005 (open); A11Y-FP-1 (recorded, not scheduled); DS-001 (`13`).
