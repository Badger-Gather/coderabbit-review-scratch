# Governing policy — index

Badger SPILL has no single policy document. The governing policy is the set below, held in this repository; each part governs in its own place. This index names the set so an audit, a training, or a public claim can cite a source. It adds nothing and changes nothing: an update to a part is made in that part, and this page only points.

| Part | Version / date | Where it lives |
|---|---|---|
| Owner decisions (build and workflow) | Consolidated 7 October 2026; kept current as rulings land | `docs/DECISIONS.md` — the decisions log is the in-repository record of the consolidated owner decisions (the consolidated prompt itself is not in this repository) |
| Deadline policy | v1 — owner decision, 7 October 2026 | Seeded in `netlify/database/migrations/002_seed/migration.sql` |
| Privacy Policy, Terms of Use, Accessibility Statement | v2.0, effective 24 October 2026 (v1.0, 16 October 2026, preserved in `docs/policy-versions.mjs`) | `site/shared/copy/public.mjs` |
| AI Policy | v1.0, effective 1 September 2026 — the intranet's text, word for word | `site/shared/ai-policy.mjs` |
| Confidentiality design (internal) | Current, undated | `docs/CONFIDENTIALITY.md` |
| Role and access rulings | Rulings of 9–11 and 30 October 2026, as amended since | `docs/ROLE-ACCESS-MATRIX.md`; enforced by `netlify/lib/roles.mjs` |

**One open question, stated plainly:** the November 2026 audit was asked to test SPILL against "the SPILL policy approved 4 Oct 2026". No document of that date or description has been found in this repository, its history, or its handoffs (audit register item O15). If such a document exists outside the repository and is produced, it supersedes this index, and the set above is re-checked against it.
