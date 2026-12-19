# Migrations guard — a Netlify build plugin template

A documented template, not builder output: `builder/init.mjs` does not
install this plugin, because most kit sites have no database and no
migrations. A site that does have Netlify migrations copies this folder
in by hand, once, as part of its own approved setup.

## What it does

Netlify applies only the migrations a deploy brings with it, and a deploy
brings only what its build copied from `netlify/database/migrations`
into `.netlify/internal/db/migrations`. That copy is a Netlify build
step that can be skipped: on 16 October 2026 three Badger SPILL builds
ran without it, carried no migrations, and published code ahead of the
database. This plugin runs after the build and stops the deploy before
it publishes when any migration is missing from the packed copy, or is
packed with different SQL. A stopped deploy leaves the published site
in place.

Ported from the production plugins, which are identical in substance:

- Badger SPILL — `netlify/plugins/migrations-guard/`
- Public — `netlify/plugins/migrations-guard/`

The gate-side half of publish safety (TOML sanity, duplicate migration
numbers, dangerous operations) is `gates/check-publish-safety.mjs`;
this plugin is the deploy-side half, and it is the one part of the
publish-safety set that *does* block — by design, at the deploy, where
the production sites put it.

## Install (per site, by hand)

1. Copy this folder to `netlify/plugins/migrations-guard/` in the site.
2. In `manifest.yml`, replace `kit-migrations-guard` with a name that
   names the site (production uses `spill-migrations-guard` and
   `bss-public-migrations-guard`).
3. In `index.js`, replace the generic recovery sentence in the
   `failBuild` message with the site's own publish route, so a stopped
   deploy tells its publisher exactly what to run.
4. Register the plugin in the site's `netlify.toml`:

   ```toml
   [[plugins]]
     package = "./netlify/plugins/migrations-guard"
   ```

5. If the site's migrations live somewhere other than
   `netlify/database/migrations`, or Netlify packs them somewhere other
   than `.netlify/internal/db/migrations`, set the `DB_MIGRATIONS_SRC`
   / `DB_MIGRATIONS_DIST` build constants the plugin reads, or edit the
   two defaults in `index.js`.

## The names it accepts

The names Netlify's copy step takes, and the only ones `check.js`
counts: a directory `<number>_<slug>` holding `migration.sql`, or a
file `<number>_<slug>.sql`.
