# hero-media

**Purpose:** image-led page openings, in three layouts — the split hero (words beside a collage of circular-cropped photographs; that crop treatment is Public's own, chosen per site, not a universal default), the band hero (a deep full-bleed band carrying one large display heading and one action), and the screenshot hero (words beside one framed screenshot of the real product — the default opening for software, docs/ANTI-PATTERNS.md AP-10). Use hero-panel instead when the opening is text-only or must be contained. No variant carries an eyebrow pill (AP-01); drawn stand-in images are not offered (AP-09) — a hero that has no real image to show should be a typography-led hero-panel, not a decorated one.

**Source:** Public's homepage hero (photo-collage circles with programme labels beside the headline) and its brand-red full-bleed band; SPILL's mascot-led opening. Generalised in refinement Pass 2.

**Configuration:** collage images are ordinary `<img>` elements — the first carries the descriptive alt text, the rest are decorative (`alt=""`) unless each shows something distinct. The band hero takes its colours from the footer tokens, so a theme's deep colour is its band colour.

**States:** split · band · mobile stacked (collage below the words, smaller).

**Accessibility duties:** text never sits on an image (WCAG 2.2: 1.4.3 cannot be verified over photography); the collage must not be the only carrier of information (1.4.1); decorative images are hidden from assistive technology with empty alt text, not omitted alt (1.1.1).

**Content:** the heading states what the organisation *does*, in the audience's words (`language/STYLE-GUIDE.md` V5 — the first line carries the point). One primary action; a second only where a real second path exists.

**Do not:** use stock photography that shows a different organisation's people; crop faces out of frame; place more than three images in the collage; add a carousel — the products show stills.
