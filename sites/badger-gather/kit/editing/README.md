# Administrative editing — the kit model

One model, three tiers, chosen per site at initialisation (`editingTier` in `site.config.json`). A site picks the lowest tier that meets its need; a higher tier is a deliberate project, not a default.

| Tier | Model | Proven by | Needs |
|---|---|---|---|
| 0 — Configuration | One facts-only `site.config.json`, schema-validated: names, contacts, navigation, feature switches. Edited as a file. | Connect `org/`, SPILL `campus/` | Nothing beyond the site. |
| 1 — Content source | All page text lives in one central content source (`content/content.json`); pages carry `data-edit-key` attributes that name their text. Editing = editing the source by the documented procedure, then re-running the gates. Legal documents are versioned entries in the same source. | Public's JSON content + build validation | The convention + `check-edit-keys.mjs`. No login, nothing extra to secure. |
| 2 — In-browser edit layer | Attribute-marked elements edited in place by a signed-in, permission-holding editor. A valid Save publishes (no draft state). Versions kept with restore; every edit audit-logged. | Connect's edit layer + edit log; SPILL's editor + coverage gate | A real backend: authentication, authorisation, storage. **The kit ships the contract and the front-end engine (`edit-layer/`), never a backend.** A site adopts Tier 2 only when it has, or separately builds, that backend. |

## What is editable where

- **Interface (Tier 2) or content source (Tier 1):** page content and headings, images/media references, logos and branding values, navigation and footer content, sections (within template shapes), form field labels and instructions, contact information, product and plan descriptions, announcements, legal documents and their effective dates, FAQs, SEO metadata, system/confirmation/error messages, email templates.
- **Configuration only (Tier 0, a deliberate act):** feature switches, integration endpoints, the editing tier itself — anything whose change alters behaviour rather than words.
- **Code only (never editable through any tier):** security controls and permission rules, payment logic and invoice-numbering rules, contractual approval states, secrets.

**The security boundary is absolute:** no editing path — interface, content, or config — can change who may do what, how money moves, or what has been approved.

## Editor notes — the annotation layer

Alongside the tiers sits one capability that is not editing at all: **notes** (`editing/notes/`). An editor can attach a note to a page or to one of its sections, read every note on the site in one list, and mark a note done. Notes live in the site's content data (`content/notes.json`) and render only inside an editing surface — never to visitors. Because a note can only annotate (it names a page and a section and carries text), it cannot reach anything on the lists above, editable or code-only; the boundary holds by construction, not by permission checks.

## The two defects designed out

1. **Hand-typed edit keys collide.** Keys are checked, not trusted: `check-edit-keys.mjs` proves every editable element on a page has exactly one key, and (Tier 1+) that the content source and the pages name the same keys both ways.
2. **Uneditable new text ships silently.** The editability gate (in `gates/`) reports user-visible text with no edit key at Tier 1+ — a fault to fix, listed plainly (report, not block; QUALITY-GATES.md items 4/8/14 are the hard gates).

Placeholders in templates (e.g. `{{amount}}` in an email) are information for the editor, never a save gate: removing one must never block a save (standing rule, 17 Nov 2026).
