# The language system

Wording treated the way the kit treats components: a versioned library of terminology, voice rules, and content patterns, resolved into each site through the five content layers, checked by gates, and reviewed alongside the visual system. Approved with the Content Design and Language System, 3 December 2026 (DEC-L1…L13).

| Thing | Place |
|---|---|
| Editorial style guide — the eight voice rules, four tones, longer-content standards, content accessibility | `STYLE-GUIDE.md` |
| Terminology registry (human record + machine companion) | `TERMINOLOGY.md`, `terminology.json` |
| Content pattern library (28 patterns, one contract) | `patterns/` |
| Email and communication standards | `EMAIL.md` |
| Sensitive language — review classes F/O/L, the five layers, hard rules H1–H5 | `SENSITIVE.md` |
| Class L locked records | `locked/` (pointers and approval records — never copies of another product's approved text) |
| Historical wording decision register | `decisions/` |
| Automated checks — Vale house style + five custom gates | `checks/` |
| Governance and the editorial QA checklist | `../docs/language/` |

**The one-sentence version for a builder:** before writing any words on a kit site, check the registry for the word, the pattern library for the message, and the style guide for the rule — in that order. If none of the three has it, that is a finding to raise, not a licence to improvise: new terminology and new patterns enter through governance (`../docs/language/GOVERNANCE.md`), with their check added in the same change.

**Follow-up integrations (not in this change):** the gallery content section (patterns rendered inside their real components, with the product switcher and variable stress cases) and the builder's three language inputs (tone, client terminology facts, environment naming) with gate 15 wired into generated sites. Both are specified in the approved proposal §9–§10 and listed in `../docs/language/GOVERNANCE.md` §6.
