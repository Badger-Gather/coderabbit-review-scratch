# sealed-panel

**Purpose:** a panel for content that is confidential — a lock medallion straddling the panel's top edge marks it as sealed before a word is read. A confidential form (SPILL's concern form is the source) is built inside it.

**Source:** SPILL's sealed concern form (design B, chosen 4 December 2026): a centred panel, the lock medallion on its top edge. Until kit 1.2.0 the treatment existed only as a hand reproduction in a builder proof — no component, and no lock icon in the kit's icon set (builder proofs 1–2, gap S-3). The lock icon (`assets/icons.svg#i-lock`) arrived with this component.

**Configuration:** markup only. The panel holds a heading, the confidentiality wording (the site's own words — the kit supplies none, because what is promised is the site's to promise), and the form or content it seals. One panel, one box: the seal sits on the panel's edge, never inside a second nested panel.

**States:** default only — a sealed panel has no interactive states of its own.

**Accessibility duties:** the medallion is decorative (`aria-hidden`) — the confidentiality is carried by the panel's wording, never by the icon alone; the panel is a labelled section.

**Do not:** use the seal on anything that is not actually confidential; nest a second bordered panel inside it; state a confidentiality promise the service does not keep.
