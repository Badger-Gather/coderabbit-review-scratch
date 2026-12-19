# Deploy record — Badger Gather corporate site

## Authorisation

Nicholas, 4 December 2026: "have it publish on netlify so I can begin to
write notes and send you copies of them to do edits." This authorises a
Netlify publish of THIS site (the Badger Gather corporate demo site) as its
own new Netlify site. No other site's settings or deploys were touched.

## Status: DEPLOYED — 4 December 2026

The cleaned site (helper-text cut, commit `bbf0da7`) was deployed as the
static folder `sites/badger-gather/` (no build step), zipped at the folder
root (260 files) and sent through the Netlify API using the `custom.netlify`
connector. The token lives in Muse's secure vault and was never read or
stored by the agent.

- Site name: `badger-gather`
- Site ID: `ada6f834-9ba9-4b6e-ad4f-af948b9212d4`
- Live URL: https://badger-gather.netlify.app
- Admin: https://app.netlify.com/projects/badger-gather
- Deploy ID: `6b1312383d68c6ae64415a59`
- Deploy permalink: https://6b1312383d68c6ae64415a59--badger-gather.netlify.app
- Deploy state per the Netlify API: `ready`, published 2026-12-04T19:19:28Z,
  production context, no error message, no required files missing.

## Redeploy — 4 December 2026 (approved by Nicholas)

Nicholas approved a redeploy carrying the day's changes: the subscription
framing, the final product names (Connect Intranet / Public website;
"Supporter Platform" is the invoice billing name for SPILL and does not
appear on the site, where the product keeps its own name), and the
helper-text cut. Deployed the same way as the first deploy: the current
`sites/badger-gather/` folder (kit commit `ddd8ff4`, branch
`character-v1.1`), zipped at the folder root (260 files), sent through the
Netlify API using the `custom.netlify` connector to the same site. No
other site was touched; the login wall (SSO) is unchanged.

- Deploy ID: `6b13533ade46b97d2d1f3e21`
- Deploy permalink: https://6b13533ade46b97d2d1f3e21--badger-gather.netlify.app
- Deploy state per the Netlify API: `ready`, published
  2026-12-04T23:56:44Z, production context, no error message, no required
  files missing. Netlify's summary reports 20 files changed against the
  previous deploy (16 generated pages and 4 assets).

## Verification — one open point

The Netlify API confirms the site is current and the deploy is published.
A direct fetch of the live pages (homepage, `connect.html`, `billing.html`,
`editor.html`) from the agent environment returned HTTP 401 and could not
be repeated, so page-level serving is not independently confirmed here.
The site record carries `sso_login: true` with context `all`, inherited at
creation. If the pages ask for a Netlify login, that team SSO setting is
the likely cause, and it can be reviewed under the site's access settings
in Netlify. Nicholas opening the live URL is the deciding check.

## Notes-feature storage (plain statement)

The demo editor's notes store is **browser-local** (localStorage in the
visitor's own browser, seeded from `content/notes.json`). Notes Nicholas
writes on the live site will live in his browser on his machine — they are
not sent to a server and are not visible from another browser or device.
That fits his stated plan (he will send copies of his notes for edits);
it is recorded here so no one mistakes the live notes for a shared store.
