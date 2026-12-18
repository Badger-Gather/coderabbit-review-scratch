# 0002 — Multi-campus SPILL: single-tenant instances, never forks

Status: accepted, standing. Date of decision: 16 November 2026.

SPILL is licensed to other campuses as managed single-tenant instances, never
forks. Each campus gets its own Netlify site, database, domain, keys and mailbox,
deployed centrally from the same tagged release of this one repository, and
customised in its own portal — never through code. There is no shared multi-tenant
database. “SPILL” is the licensed program name; each campus prefixes it with its
own name and uses its own logo and mascot, and “Badger SPILL” remains UW–Madison's
name for its own instance. Accounts and sign-ins are per-campus, managed by each
campus's own admins; the centre's only direct power over an account is an immediate
disable for safety or abuse.

Source: `docs/DECISIONS.md`, “SPILL on more than one campus — 16 November 2026”.
(The entity and IP paragraphs of that entry are not repeated here; the licensing
entity's name as written in that entry was later corrected by the owner — see the
seeding handoff of 7 December 2026.)
