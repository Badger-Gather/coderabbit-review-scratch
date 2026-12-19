# motion-feedback

**Purpose:** the shared feedback motion — one pulse on a success surface, a shake beside an error, rows staggering in at 30ms, and a badge trailing its card by 50ms — so outcomes land visibly instead of changing silently.

**Source:** the 10 December 2026 animation audit, draft B (`ANIMATION-AUDIT-2026-12-10.md` §3/§5), built fix-the-kit-first for Connect and Public to adopt (Connect toast/flash row and `.count-badge`; Public `.done-panel`, words tag, word-cloud stagger). SPILL is kit-independent and is not a consumer.

**Configuration:** classes `k-motion-pulse`, `k-motion-shake`, `k-motion-stagger` (on the list; rows past the twelfth arrive with the twelfth), and `k-motion-badge-trail` (on the badge/tag). Re-trigger with `KitMotion.pulse(el)` / `KitMotion.shake(el)` / `KitMotion.replay(el)`, or declaratively `data-motion-pulse="<id>"` / `data-motion-shake="<id>"` / `data-motion-replay="<id>"`. Only the surface's own animation ending removes the pulse/shake class (a child's does not cut it short), and `replay` on an element carrying neither entrance class does nothing rather than adding one unasked. All values are tokens (`--motion-pulse` 280ms, `--motion-shake` 360ms, `--motion-stagger` 30ms, `--motion-badge-trail` 50ms, `--ease-out` / `--ease-in-out`).

**States:** at rest · pulsing (once) · shaking (once) · rows settling · badge trailing · reduced-motion: static, same text and state.

**Accessibility duties:** the shake sits beside the error's remedy text and reference number, never instead of them — error text is untouched by this primitive. Reduced-motion form is complete: durations collapse to 0ms in tokens.css and animations are removed here, leaving a static surface, identical content, and no class or listener behind. The pulse confirms an outcome that has actually happened; it never announces success early. WCAG 2.2: 2.3.3, 4.1.3.

**Do not:** stagger menus or other high-frequency surfaces (they appear together or not at all); let a stagger queue a long list; pulse or shake on a loop; use the shake as the only error signal; play icon motion except by click — the click-only single-closest-icon rule (12 November 2026) is untouched.

**Flag watch:** if this primitive gains per-site flags or variant switches (per-site pulse shapes, shake strengths as switches, stagger modes), flag it for Nicholas's decision — inline it back into the site or split it deliberately; never quietly extend it again. Token overrides are the sanctioned per-site difference, not flags.
