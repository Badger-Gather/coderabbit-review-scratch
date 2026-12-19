# footer

**Purpose:** the site footer — brand line, product links, legal links, and the legal-entity line. Carries the Consistent Help duty: contact/help items appear in the same relative order on every page (WCAG 3.2.6).

**Source:** Public's footer structure + the corporate site's decided footer content (legal entity name in the footer only, never in body branding).

**Configuration:** link lists come from `site.config.json` (`navigation`, `legalPages`); brand line, year, and entity are editable keys.

**Variant: funder (Nicholas, 4 December 2026).** A footer can carry a funder pattern of three parts: the **copyright line** naming the holder; a **funding sentence** naming the funder, with both organisations linked (the organisation's name links to its site); and the funder's **logo, which is never displayed in the footer** — clicking the funder's name opens the logo in a pop-up. Built for SPILL and Public the day it was ruled; the sentences themselves are the client's layer-3 content, the pattern is the kit's. The pop-up is the `dialog` component (a declared dependency when this variant is used):

```html
<p class="k-footer__legal">© <span data-edit-key="footer-year">2026</span> <span data-edit-key="footer-entity">Legal Entity LLC</span>. All rights reserved.</p>
<p class="k-footer__funding"><span data-edit-key="footer-funding">‹Organisation› is funded in part by <button class="k-footer__funder" type="button" data-dialog-open="funder-logo">‹Funder name›</button></span>.</p>
<dialog class="k-dialog" id="funder-logo" aria-label="‹Funder name›">
  <img src="‹funder logo›" alt="‹Funder name› logo">
  <p><a class="k-link" href="‹funder site›">‹Funder name›</a></p>
  <p class="k-dialog__actions"><button class="k-btn k-btn--quiet" type="button" data-dialog-close>Close</button></p>
</dialog>
```

**States:** link hover/focus only — a footer has no interactive states of its own.

**Accessibility duties:** labelled `<nav>` landmarks per column; 44px link rows; focus visible.

**Do not:** reorder columns per page; put the street address here (decided: no street address on the website — invoices and W-9 only); add social links without a decision.
