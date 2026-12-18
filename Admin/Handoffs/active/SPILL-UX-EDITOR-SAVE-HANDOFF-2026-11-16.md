# SPILL — UX Editor Save (Placement Audit Finding 3) — Handoff

**Screenshots for Nicholas's approval (VISUAL — this joins a publish set only after he approves these):**
- `~/workspace/shots/spill-ux-editor-save-desktop-1440-2026-11-16.png` — desktop 1440px, Website tab scrolled 12,000px down the ~32,940px page: Save row in view directly under the portal header, section index beneath it.
- `~/workspace/shots/spill-ux-editor-save-phone-390-2026-11-16.png` — phone 390px, same page scrolled 12,000px down: Save row in view directly under the header.
- `~/workspace/shots/spill-ux-editor-save-email-desktop-1440-2026-11-16.png` — desktop, Email Templates tab scrolled 3,000px down: Save row under the header, template bar beneath it.

**Status:** COMPLETE. Branch `spill-ux-editor-save-2026-11-16`, tip `f8ba681`, off main `b80ed05`, in its own worktree (`_work/wt-ux-editor-save-2026-11-16`). No merge, no push, no publish.

## What was ruled
Placement audit Finding 3 (`~/workspace/UX-PLACEMENT-AUDIT-2026-11-16-SPILL.md`): the Website & Email editor is one ~32,900px page and its only Save row (Save / Save Draft / Publish / Discard Draft) sat once at the top (y≈439). Nicholas ruled BUILD on 2026-11-16: make the existing Save row sticky directly under the portal header, on this page only. No duplicate row per section, no change to any action, no other page, no wording changes.

## What was built (4 files, +73/−27)
- `site/assets/css/portal-admin.css` — `.editor-toolbar` is now `position: sticky` at `top: var(--editor-toolbar-top)` (z-index 25, between the header's 30 and the tab bars' 20), with the same soft shadow the existing sticky bars carry. Comments for `.tpl-bar` / `.site-index` updated to name the stack they now sit in.
- `site/assets/js/portal/editor/common.js` — the shared toolbar (`draftToolbar`, used only by the Website & Email page) now measures and places the whole sticky stack: `headerHeight()` + `toolbarHeight()` = `stickyStackTop()`; `placeEditorBars()` sets the toolbar's top to the header height and the section index / template bar tops to header + toolbar. A `ResizeObserver` on the toolbar plus a window-resize listener re-run placement whenever the toolbar's height changes (its status badges and result messages change its height), so the bars below never slide under it.
- `site/assets/js/portal/editor/site.js` and `site/assets/js/portal/editor/email.js` — their local `stickyTop()` helpers (which place the section index / template bar and compute jump/flip landings) now use the shared `stickyStackTop()`, so those bars stack under the toolbar and their scroll landings account for both bars.

Nothing else changed: the four actions, their order, their wording, and every other page are untouched. Search All Text has no toolbar, so its save bar still measures the header alone, as before.

## Proof (seeded rig, fictional data only)
Measured at scrollY 12,000 of a 32,940px page, desktop 1440×900:
- Portal header 0–76px; Save toolbar 76–217px (`position: sticky`, top exactly at the header's bottom edge); section index 217–302px — stacked, nothing covered.
- All four actions worked from the sticky row while scrolled deep: Save Draft → "Draft saved."; Publish → confirm → "Published. Version 2 is live."; Save → published at once; Discard Draft → confirm → "Draft discarded."
- After those actions the toolbar grew to 225px tall (result message) and the section index moved down with it (top 301px) — placement tracks the toolbar's height.
- Email tab, scrolled 3,000px: template bar 217–296px, directly under the toolbar.
- Phone 390×844, scrolled 12,000px: header 0–61px, toolbar 61–276px, section index 276–496px. Note for Nicholas: on a phone the stack is tall — the toolbar wraps to two button rows and the section index wraps to several rows, as both already did — so the sticky stack takes about 496px of the 844px screen. The ruled fix is in place; if he wants the phone stack shorter, that is a separate ruling.

## Checks
- `npm run check`: 0 errors, 1 warning — the tutorials re-record warning, which is pre-existing on main (it lists 18 portal files, most untouched by this build). No scenes re-recorded in this build.
- Editor/content suites (full `npm test` NOT run — it is the publish gate): core — save-publishes, content-rules, practice-email-editor, search-text-settings, forms-summary, forms-previous, all pass; browser — save-browser (6), forms-browser (10), popup-edit-browser (12), all pass, 0 fail.
- Milestones: `~/workspace/spill-ux-editor-save-2026-11-16-milestones.md`.
