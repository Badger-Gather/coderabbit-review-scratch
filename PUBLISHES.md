# Publishes

One line per publish, in this form:

`date · Connect vX.Y.Z · commit … · Netlify deploy … · migrations to NNN`

Kept by the publish step: when a publish is live and its Netlify deploy is known, one
line is appended here. For Connect that is the end of the publisher run Nicholas makes,
which already verifies the commit, the deploy and the live site before it finishes; the
line is committed with the publish's own paperwork. The version is the one the changelog
entry for that publish carries (`repo/modules/changelog.json`).

The three lines below are the record the convention starts from. The November publishes
shipped before versions were kept, so they are recorded under v1.3.0 — the release whose
changelog entry names them. Commit and deploy IDs are as recorded in the publish
handoffs and in Netlify's own deploy list for the site, read 28 November 2026.

2026-11-24 · Connect v1.3.0 · commit fb79b40d · Netlify deploy 6b05be03 · migrations to 073
2026-11-24 · Connect v1.3.0 · commit 634a92fd · Netlify deploy 6b060e33 · migrations to 073
2026-11-28 · Connect v1.3.0 · commit fc208b50 · Netlify deploy 6b0b2640 · migrations to 073

## Staging — on demand, for big changes only

Staging is not a standing site and not a step in an ordinary publish. It exists so a big
change can be looked at running before it reaches members, when Nicholas asks for it.

- The `staging` branch carries the change. Netlify builds it as a branch deploy at
  https://staging--badger-supports-intranet.netlify.app.
- Staging runs against the `staging` database branch — a copy-on-write fork of the
  production database, made 28 November 2026. Its connection string is held in the
  site's NETLIFY_DB_URL variable for the staging branch, the branch-deploy and the
  deploy-preview contexts only; the production context holds no such variable and
  keeps the platform's own database.
- Every production secret is blank in the branch-deploy and deploy-preview contexts
  (set 28 November 2026), so no non-production deploy can use production keys.
  Google sign-in is production-only, so on staging, sign in with a member's Connect
  password (the fallback door); the accounts are the staging database's copies.

To spin staging up (when Nicholas asks):

1. Put the change on the `staging` branch and push it. (The branch was created locally
   on 28 November 2026 at fc208b50; the first push goes the usual way, from Nicholas's
   Terminal.)
2. Wait for the branch deploy to go ready, then open the staging address.
3. Prove the staging database is the one answering before trusting anything seen
   there: on staging, change something harmless (for example a test member's display
   name) and confirm the change does not appear on the live site. If it appears live,
   stop — staging is pointed at production and must not be used until that is fixed.
4. Nicholas reviews at the staging address and rules: publish, fix, or drop.

To take staging down: reset the `staging` branch to `main` and push, or delete the
branch. The `staging` database branch can be reset from the production branch in
Netlify, or left standing — it costs nothing while idle and holds only a copy.
Nothing about staging is required for an ordinary publish: `main` still publishes
exactly as before.
