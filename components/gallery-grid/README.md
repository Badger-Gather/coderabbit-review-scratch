# gallery-grid

**Purpose:** a set of photographs or illustrations with captions — the visual evidence section of a page. Uniform frames keep a mixed set coherent; captions say what each image shows.

**Source:** Public's photography-led pages (photo panels, the Wall of Support's arranged notes) and the kit's imagery approach (`assets/README.md`): images are interface material, framed by the panel system.

**Configuration:** `.k-gallery__item` figures in `.k-gallery`; three to nine items. Images are the site's own photographs or kit illustrations — never hotlinked.

**States:** default · mobile single column.

**Accessibility duties:** the first image of a set carries descriptive alt text; images whose captions fully describe them take `alt=""` to avoid duplication (WCAG 2.2: 1.1.1); aspect ratio is fixed by CSS so layout does not shift as images load (craft rule, protects CLS).

**Content:** captions are facts — what, where, when — in the site's voice; a caption never repeats the section heading.

**Do not:** use a gallery as decoration filler between sections that have no visual story; mix portrait and landscape originals without the frame crop (the frame handles it — check faces survive the crop).
