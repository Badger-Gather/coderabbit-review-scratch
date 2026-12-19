# section-editorial

**Purpose:** long-form reading pages — About, history, programme stories, explanations — composed as editorial text on the paper: a lede, measured paragraphs, a floating fact box, and a pull quote. This is the layout that keeps a text page from becoming a document pasted into a panel.

**Source:** the products' own long pages (Public's programme and history pages; Connect's policy-linked module text) read at their real measure; the composition rules are `docs/COMPOSITION.md` §4 and the `.k-prose` composition in `tokens/base.css` (refinement Passes 2–3).

**Configuration:** content sits in `.k-prose`; the fact box (`.k-factbox`) holds at most five short facts as a definition list; the pull quote is optional and used at most once per page.

**States:** default · mobile (fact box un-floats and sits above the text).

**Accessibility duties:** reading measure stays near 65 characters (WCAG 2.2: 1.4.8 is AAA, adopted here as craft); the fact box is an `aside` with a label, and its facts also appear in the text flow where they are load-bearing (1.3.1); quotations use `blockquote` + `cite`.

**Content:** the lede carries the point (STYLE-GUIDE V5); every fact in the fact box is verifiable and dated where it can go stale; a quotation is real, attributed, and short. Editorial pages end with a next step.

**Do not:** put editorial text inside a card grid; set body copy below the body floor token; use a pull quote for the organisation's own marketing sentence — quotes are other people's words.
