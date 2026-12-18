# Publishes

One line per publish of the Badger SPILL website (badgerspill.org), oldest first, in this
fixed form:

`YYYY-MM-DD · SPILL vX.Y.Z · commit <short> · Netlify deploy <short> · migrations to NNN`

A publisher's closing step appends its line here, from the facts the publisher itself
verified — the commit it published, the deploy it made, the migration high-water it read —
by running `node ops/publish-line.mjs --date YYYY-MM-DD --version X.Y.Z --commit <sha>
--deploy <id> --migrations NNN`. The check suite keeps this record in step with
package.json and the changelog's newest entry (ops/check-versioning.mjs).

Publishes from before the versioning convention carry "(before versioning)" in place of a
version, and are listed only where all four facts — date, commit, deploy, migration level —
are evidenced in the project's records. Publishes whose records do not carry all four are
not listed; the gaps are named in the versioning build handoff of 28 November 2026.

2026-11-23 · SPILL Assembly 2 (before versioning) · commit 210f41f · Netlify deploy 6b04f861 · migrations to 073
2026-11-24 · SPILL Assembly 4 (before versioning) · commit 8e59144 · Netlify deploy 6b0673bc · migrations to 074
2026-11-26 · SPILL Assembly 7 (before versioning) · commit 6b94997 · Netlify deploy 6b07e736 · migrations to 074
2026-11-26 · SPILL Assembly 8 (before versioning) · commit 404aa0a · Netlify deploy 6b08bf7e · migrations to 075
2026-11-27 · SPILL Assembly 9 (before versioning) · commit 2f5a2dd · Netlify deploy 6b09dba2 · migrations to 075
2026-11-28 · SPILL Test-Marking (before versioning) · commit f62ac4c · Netlify deploy 6b0b3529 · migrations to 076
2026-11-28 · SPILL v1.0.0 · commit 0dbba9f · Netlify deploy 6b0b7e10 · migrations to 077
2026-11-29 · SPILL v1.1.0 · commit 32debcc · Netlify deploy 6b0cc10e · migrations to 079
