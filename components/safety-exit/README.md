# safety-exit

**Purpose:** a fixed pill on every page that leaves the site at once for a calmer place — for a reader who needs this site gone from their screen and from their Back history, quickly and without being asked anything first.

**Source:** SPILL's Safety Exit (`site/assets/js/lib/safety-exit.js`, `site/shared/safety-exit.mjs`, `test/safety-exit.test.mjs`, at SPILL `main`) and Public's Safety Exit (`src/render/layout.mjs`, `src/client/site.js`, `test/safety-exit.test.mjs`). Both production sites ship this on every page; the kit held no equivalent (kit gap audit, 8 December 2026 — SPILL Gap 10, Public Gap 8), so a kit-built support site would have shipped without a safety feature.

**Configuration:** one pill per page, placed by the page shell (never inside page content). The label is editable copy: the link text carries `data-edit-key="safety-exit-label"`. The destination is a site setting, never hard-coded in a page: the shell renders the setting's value into the link's `href` and into `data-safety-exit-destination`, and `component.js` re-validates it before use. A destination counts only as a complete `https://` address, exactly as written — no padding, no other scheme, no credentials, nothing riding along — and an unset, empty, or unusable value falls back to the setting's default, `https://www.google.com/`. The shipped markup's `href` is that default, so the no-JavaScript link points where the setting points until a site changes the setting.

**How it works:** `component.js` exposes `window.KitSafetyExit`:

- `DEFAULT` — the fallback destination, `https://www.google.com/` (the same default on both production sites).
- `isDestination(value)` / `destinationFor(value)` — the shared usable-destination rule and the destination in force for a stored value (the value when usable, the default otherwise).
- `leave()` — the exit itself, also wired to the pill and to the rapid-repeat key press.

**Behaviour — the contract both sites agree on:**

- **Works with no JavaScript.** The pill is a plain link to the configured destination; the script only makes leaving faster and harder to undo.
- **One press leaves at once.** With JavaScript, a press (caught in the capture phase, ahead of the page's own click handlers) opens the destination in a new tab and `location.replace`s the current page with it, so Back does not return; it also tries to close the current tab, which a browser allows only for a tab a page opened itself — the replacement is what guarantees the exit.
- **The rapid-repeat key press leaves at once.** Three presses of the key within one second, auto-repeat not counted, do the same. See the reconciliation note below for which key.
- **Stays on top of modals.** A modal `<dialog>` makes everything outside it inert, this link included — so while any modal dialog is open, the component moves the pill inside the topmost one, the one place a press can always land, and moves it back to its original place when the last modal closes. No pop-up can cover it or take its press.
- **Stands down unsaved-changes guards for that navigation.** A page's `beforeunload` guard (a half-written form, an open editor) never asks first: the guard's `preventDefault`/`returnValue` are ignored for the exit and restored a moment later if the page is somehow still there.
- **Reports nothing anywhere.** No analytics, no logging, no network call, no storage: nothing about a press, a key press, or a destination is sent or written down.

**Reconciled differences between the two references:**

- **The rapid-repeat key: Shift ×3 (SPILL), not Escape ×3 (Public).** SPILL chose Shift deliberately, on the GOV.UK "Exit this page" pattern: Escape is how menus, pop-ups, and dialogs close all over these sites, so counting Escape would throw a person out for closing things in quick succession, while a bare Shift press does nothing else on the page. Public's Escape ×3 is the older, unreasoned choice. The kit adopts Shift ×3; a site that has shipped Escape ×3 should treat moving to Shift as a safety fix, not a preference.
- **Unsaved-changes guards: stood down (SPILL), not ignored (Public).** Public's script carries no guard handling (its test even asserts the word is absent — Public's pages raise no such guard on the exit path). SPILL's portal does raise them, and its exit stands them down. The kit adopts SPILL's behaviour because the task of this component is that leaving never asks first, and a kit site may carry a write-in form.
- **On top of modals: relocation (SPILL), not a high `z-index` alone (Public).** Public's pill is `position: fixed` at `z-index: 40`, which a native modal dialog's top layer still covers and inerts. SPILL moves the pill into the topmost modal. The kit adopts relocation, and keeps a high `z-index` for the non-modal case.
- **Size: the kit's target floor, not either site's size.** SPILL's pill is 32px tall and Public's is 48px; the kit's house rule is `--target-min` (44px), so the kit pill's minimum height is the token.
- **Agreed, no reconciliation needed:** the default destination (`https://www.google.com/`), the complete-`https`-only destination rule with fallback, the new-tab + `location.replace` + try-to-close exit, the fixed bottom-right position, and no reporting.

**States:** resting (fixed, bottom right) · hover · `:focus-visible` · inside a modal (relocated, same appearance) · leaving (one-way; a second press while leaving does nothing).

**Accessibility duties:** a real link with a label that names the action out of context; minimum target `--target-min`; focus always visible and never obscured — the pill is fixed and, inside a modal, part of that modal's focus order, so keyboard and screen-reader users can reach it while a dialog is open. WCAG 2.2: 2.4.7, 2.5.8, 2.4.11. The key-press exit is an addition, never the only way out: the pill itself is always present and operable.

**Do not:** hard-code a destination in a page or in this component's script (the setting, validated, is the only source); add a confirmation, a reason prompt, or any step between the press and leaving; report, log, or measure a use of it; let a modal, banner, or editor bar cover it; remove the plain-link behaviour to make the script mandatory; use it as an ordinary "leave this section" navigation control — it is the site's emergency exit, and it appears once, on every page.
