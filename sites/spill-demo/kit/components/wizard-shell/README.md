# wizard-shell

**Purpose:** a guided multi-step flow — progress indicator, one job per step, a review step, and one confirm action at the end.

**Source:** the products' settings wizards (SPILL/Connect), including the preview-and-confirm-before-a-consequential-action pattern.

**Configuration:** steps are `.k-wizard__panel[data-step]`; the flow's own validation sets `data-valid="false"` on the shell to hold Continue. The start control is supplied by the page and must read **"Start Wizard: ‹name›"** (L-07).

**States:** closed · step n of N (first / middle / review) · Back disabled on step 1 · Continue held by validation · finished (the flow replaces the shell with its confirmation — see toast/dialog patterns).

**Accessibility duties:** progress list carries `aria-current="step"`; each panel is labelled "Step n of N: name"; focus moves to the panel heading when the wizard opens; entered data is never discarded by Back. WCAG 2.2: 2.4.6, 3.3.7, 4.1.3.

**Do not:** label the start button "Start" or "Begin"; split one job across two steps; commit anything before the review step's confirm.
