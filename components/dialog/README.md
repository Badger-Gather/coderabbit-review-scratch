# dialog

**Purpose:** a modal confirmation (or short task) that interrupts deliberately — used before consequential, hard-to-reverse actions.

**Source:** SPILL's confirm-before-send and Connect's confirmation prompts, on the native `<dialog>` element.

**Configuration:** opener carries `data-dialog-open="<id>"`; the dialog dispatches `k-dialog-confirm` — the page performs the action, the component never does. **Drag is an enhancement layered on the native `<dialog>` element, never a replacement for it** (recorded 8 December 2026, kit-gap audit Gap 26): a product may add dragging to a native dialog, but the native element and its `showModal` duties below stand with or without drag — Connect's draggable custom dialogs, which re-implement and re-prove focus and gesture behaviour by gate, are the counter-example, not the model.

**States:** closed · open (focus inside, backdrop shown) · closed-by-Escape (= cancel, never confirm).

**Accessibility duties:** `showModal` for focus containment; focus returns to the opener on close; the dialog is labelled by its heading; sticky headers must not obscure it (WCAG 2.4.11). Confirm buttons name the action ("Remove item"), never "OK"/"Yes". WCAG 2.2: 2.4.11, 2.1.2, 4.1.2.

**Do not:** use a dialog for ordinary information (use a section or toast); put a long form in a dialog; make Escape confirm anything; replace the native `<dialog>` element with a custom popup in order to get drag or any other enhancement.
