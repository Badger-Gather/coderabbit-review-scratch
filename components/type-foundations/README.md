# type-foundations

**Purpose:** the shared typography patterns — text-box trim, reserved bold width, underline offset, hyphenation, superscript spacing, curly quotes, middle truncation, and the fluid type steps — as opt-in classes over tokens, so Connect and Public adopt one form instead of re-deriving each hack per surface.

**Source:** the 10 December 2026 animation/design adoption, Video 3 typography hacks, card Q-1263; extension audits `connect-extension.md` / `public-extension.md` (Video 3 rows). Connect and Public are the sources of truth for current behavior (underline at .18em live on both; segmented buttons already immune to bold shift by always being bold; file names wrap rather than truncate on Connect). SPILL is kit-independent and mirrors these patterns at site level (Q-1266), never by vendoring.

**Configuration:** classes `k-trim`, `k-reserve-bold` (+ `--selected`, `data-text` mirroring the label), `k-underline`, `k-hyphenate`, `k-sup`, `k-quotes`, `k-truncate-middle` (`__head` / `__tail`). Tokens: `--underline-offset` 0.2em, `--underline-thickness`, `--type-trim` / `--type-trim-edge`, `--weight-reserve`, `--sup-size` / `--sup-shift`, and the pre-existing `--text-fluid-300…700` clamp() steps. Text-box trim is `@supports`-gated: unsupported engines keep today's padding exactly. Hyphenation requires `lang` on the element or an ancestor. Middle truncation requires `title` plus visually hidden full text.

**States:** at rest only — these patterns have no interactive states; selection weight change (reserved bold) is the one state change, and it must not move the row.

**Accessibility duties:** truncated text stays reachable in full (title, visually hidden text, and the surrounding record — never the only copy); the hidden bold reserve is generated content and is not announced; hyphenation never applies to identifiers, emails, or file names; superscript markers keep their reading order in the text. WCAG 2.2: 1.4.10, 4.1.2.

**Curly-quote guidance (copy rule, not a rewrite):** write “ ” ‘ ’ and the curly apostrophe in copy itself. This is guidance for new and edited text only — it never licenses silently rewriting existing editable text, ported form wording, or carried-over organisational text; wording changes are declared. Connect already complies; Public's straight apostrophes are a declared content pass at adoption (Q-1265), not a find-and-replace.

**Do not:** small-caps exact acronyms (GSSF, SSFC, ASM, PSG, SMHH) — held for Nicholas's ruling, acronyms stay exact; line-clamp member names, titles, or editable text so the full text is unreachable — held; truncate a member's name or a title with the middle-truncation pattern (file names only, extension preserved); apply `k-hyphenate` where no `lang` is set or over `overflow-wrap` identifier surfaces; let `data-text` drift from the visible label it reserves for.

**Flag watch:** if this component gains per-site flags or variant switches (per-site trim modes, truncation modes, hyphenation switches), flag it for Nicholas's decision — inline it back into the site or split it deliberately; never quietly extend it again. Token overrides (for example a site holding `--underline-offset` at its live .18em) are the sanctioned per-site difference, not flags.
