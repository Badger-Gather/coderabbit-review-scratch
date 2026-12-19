# toast-status

**Purpose:** a transient status message confirming an outcome — or reporting a failure with its next step.

**Source:** the products' status notifications; the truthful-confirmation rule (a success message only for an operation that actually succeeded — lessons register).

**Configuration:** `kitToast(message, kind)` with kind `success | error | info`. One `.k-toast-region` per page. **Permitted implementation detail — the split live region** (Connect's technique, recorded 8 December 2026, kit-gap audit Gap 28): an implementation may render the visual toast host `aria-hidden="true"` and carry the announcement in a separate live region, instead of making the visible region itself the live region; the announcement, timing, and persistence duties below are unchanged either way — in particular, error toasts persist until dismissed under both shapes.

**States:** shown · auto-cleared (success/info, 6s) · persistent until dismissed (error) · dismissed.

**Accessibility duties:** `aria-live="polite"` region; toasts never carry the only copy of essential information; focus is never stolen. WCAG 2.2: 4.1.3, 2.2.1 (errors exempt from the timer by design).

**Do not:** announce success before the operation completes; put actions that must be taken inside a toast that will disappear (errors that need action belong in the page, with the fix — the toast may point there); mark the status kind with a coloured bar on one edge — the status colour is carried by the toast's full outline (Nicholas's ruling, 3 December 2026: no coloured accent bars on cards or panels).
