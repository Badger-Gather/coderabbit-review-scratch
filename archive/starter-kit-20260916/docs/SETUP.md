# SETUP — empty repository to a live site with one working sign-in

Ordered. Each step names the thing you do and the way you know it worked. Nothing here is
optional, and steps 1 and 2 are the ones people skip.

Everything below was read out of the code on 16 September 2026, not carried forward from an
earlier document. Where the repository's own documents disagree with each other, that is
flagged rather than resolved.

---

## 0. Before anything

**Build the source tree you are forking from.**

```bash
npm install
npm run build
```

It must reach `build_public: leak audit clean over N published files`. If it throws, fix that
first. A fork inherits the fault and you will debug it as though it were yours.

---

## 1. Fill in the config

Copy `starter-kit/org.config.json` somewhere outside the tree and fill it in.
`starter-kit/org.config.badger.json` is the same shape with Badger's answers in it.

```bash
node starter-kit/scripts/check_config.mjs my-org.json
```

Read every line it prints, including the notes. Two of them describe policy you are choosing
rather than inheriting: whether sign-in is restricted by country, and whether an email domain
is required. **There is no email-domain rule in the shipped code** — verified 16 September
2026 by grepping `netlify/lib` and `netlify/actions` for a domain predicate and finding none.
Every `wisc.edu` in the tree is data.

`fork.mjs` refuses to run while a P0 stands.

---

## 2. Fork

```bash
node starter-kit/scripts/fork.mjs --config my-org.json --out ../my-org-intranet
```

It prints what it did, what it rewrote, and a numbered list of what it could not do. **Read
the owed list before you go on.** It is the difference between a site that works and a site
that looks like it works.

Then, in the new tree:

```bash
cd ../my-org-intranet
npm install
git init && git add -A && git commit -m "Forked from the Badger Supports intranet"
git config core.hooksPath .githooks     # once per clone, or the commit guards never run
npm run build
```

`npm run build` must reach the leak-audit line. If it names a module, see `docs/CONTENT.md`.

---

## 3. GitHub

Create a **private** repository and push. `public/`, `preview/*.html` and `out/` are ignored;
seven generated-but-committed files are not, and must be in the push. `npm run build`
regenerates all of them, so build before the first push and commit whatever it changes.

---

## 4. Netlify

Create the site from the repository. `netlify.toml` supplies the rest — build command,
publish directory, functions directory, bundler. Nothing needs to be typed into the Netlify
build settings.

**Provision Netlify DB (Neon) on the site.** `netlify/lib/db.mjs` calls `getDatabase()` from
`@netlify/database` with no arguments; `docs/DECISIONS.md` line 441 records that
`NETLIFY_DATABASE_URL` is **not** a project variable — the extension provisions it at function
runtime. Do not set it by hand.

Migrations live in `netlify/database/migrations/` and are applied on deploy by the platform.
*Unverified from the repository: nothing in the tree applies them, and the only migration
runner in the code replays them locally for PGlite. `docs/ARCHITECTURE.md` and
`docs/BUILD-AND-DEPLOY.md` both state the platform does it; neither could be confirmed by
opening a file.* Watch the first deploy log and confirm it before trusting it.

All eleven migrations are safe on an empty database: every table is `CREATE … IF NOT EXISTS`,
every column `ADD COLUMN IF NOT EXISTS`, and every data statement is a no-op on empty tables.

---

## 5. Environment variables

Three names. Set them in the Netlify site settings, not in a file.

| Name | What it is | After first use |
|---|---|---|
| `NETLIFY_DATABASE_URL` | Provisioned by the Netlify DB extension at function runtime. | Leave it alone. |
| `BOOTSTRAP_SECRET` | Lets you create the first account. Also unlocks real error text. | **Delete it and redeploy.** |
| `WALL_NOTES_URL` | Optional. Defaults to empty. | — |

**A variable is invisible to the function until the next deploy.** And per
`docs/RUNBOOK-backend.md`, setting one as "secret" through the connector *reports success and
stores nothing* — set it unflagged and read it back.

---

## 6. The first account

There is no seed file, no seed script and no sign-up page. The header comment on the
`bootstrap` action in `netlify/functions/api.mjs` says why: *"Nothing is ever seeded from a
repository — no roster file, no password file, no seed script that ships with the code."*

So the first account is created by calling the running site.

```bash
curl -s https://YOUR-DOMAIN/api \
  -H 'content-type: application/json' \
  -d '{"action":"bootstrap","secret":"YOUR_BOOTSTRAP_SECRET",
       "username":"you@example.org","password":"at-least-8-characters",
       "name":"Your Name","tier":"super"}'
```

Two locks: the secret must match, and the `people` table must hold **fewer than two** rows.
Past that ceiling `bootstrap` refuses, and everyone else arrives by roster upload.

**Every refusal returns the same generic `"Unknown action."`** — a wrong secret, a missing
environment variable and a typo'd action are indistinguishable. If it refuses, check in this
order: the variable exists, a deploy has happened since you set it, the `people` table has
fewer than two rows.

The account is created with `must_change = TRUE`, so the first sign-in forces a password
change. The privacy-notice acceptance gate fires too, which is why `repo/modules/legal.json`
has to have real sections in it before anyone can get past the sign-in screen.

---

## 7. The roster

Admin → import, or the `adminImportPeople` action. One header row. It is refused with *"The
header is missing an email column"* unless a column maps to `username`.

The template is 28 columns and **only Email is required**. Columns are matched by key, label
or alias; unknown columns are reported and ignored. `netlify/lib/fields.mjs` is the single
definition — it generates the template, the header aliases, the typed parsing and the
`fieldRegistry` action, and `people.mjs` refuses to boot if it ever declares the reserved
`area` key.

`fork.mjs` renames the Directorate column to your `taxonomy.unitNoun` and rewrites its help
sentence. That sentence matters: **the upload assigns a unit only on an exact match**, and a
typo silently leaves somebody with no unit.

---

## 8. Close the door

Delete `BOOTSTRAP_SECRET` and redeploy.

---

## 9. DNS

One record. A CNAME for your member subdomain, pointing at the Netlify site. The apex stays
wherever it is. Attach the custom domain in Netlify first, then make the DNS change.

If `web.redirectFrom` was empty in your config, `fork.mjs` left two 301 rules in
`netlify.toml` pointing at a placeholder host. Delete them or name a real old address.

---

## What a deploy costs

From `docs/RUNBOOK-backend.md`: the free tier is 300 credits a month, Pro is 3,000, and **a
production deploy is 15 credits, flat**, on either plan. A failed deploy is 0. Reading the
deployed site — pages, `/api`, checks run against live — is free. Running out **pauses the
site**, and auto-recharge is off deliberately.

Budget accordingly: standing a new site up is a lot of deploys.

---

## One contradiction this kit did not resolve

Three documents in this repository disagree about branch deploys.
`docs/BUILD-AND-DEPLOY.md` section 2 says a push to a non-`main` branch is "a free deploy
preview with its own URL — use one before every merge". `CLAUDE.md` says "There are no
previews and no branch deploys". `docs/RUNBOOK-backend.md` hedges.

**Check your own Netlify settings before relying on a preview.** For a new site the safe
assumption is the strict one: `npm run check` locally is the only pre-push proof you have.
