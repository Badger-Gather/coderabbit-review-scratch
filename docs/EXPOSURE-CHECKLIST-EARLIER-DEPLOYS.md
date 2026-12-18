# Exposure checklist for earlier deploys (START-HERE E2)

Ruled 30 October 2026: decision A accepted and recorded, B left as it is (DECISIONS › *Earlier deploys' exposure accepted*).
Rebuilt from the repository's history on 30 October 2026; the 25 October version was lost with its cloud container.

## What changed, and what this checklist is for

From the commit that added `netlify.toml` (`014af9c`, 7 October 2026) until `dc869e3` (25 October 2026), it published
`site/` as written: every file in it, with every developer comment. Since `dc869e3` it publishes `dist/`, a cleaned
copy built by `ops/artifact.mjs` (an allowlist of files, comments removed). This checklist covers what the earlier
deploys put on the public web that today's build would not, and where it may still be readable.

## What the earlier deploys published that `dist/` would not

Measured on 30 October 2026 by running today's allowlist (`ops/artifact.mjs › allowed`) over every file ever added
under `site/` up to `dc869e3^`, and by reading the files of `dc869e3^`.

| # | What | When | Found | Risk |
|---|---|---|---|---|
| 1 | Developer comments in every page, script and stylesheet | 7–25 Oct | Internal notes: the owner's rulings with his quoted words and dates, file paths, queue and log IDs, design reasoning. 228 lines in the `dc869e3^` files mention the owner, an October 2026 date or a log ID | Low: reputational. No secret was found (row 4) |
| 2 | Email addresses in those files | 7–25 Oct | Only role addresses (`hiring@`, `hello@`, `admin@`, `spill@badgersupports.org`), example and fictional addresses. No person's own address | None beyond what the site shows anyway |
| 3 | A file today's allowlist refuses | 7 Oct, until removed | `assets/fonts/lazy-dog.ttf` (added in `21f4a48`), an earlier copy of the heading font. Every other file ever published is on today's allowlist | Licence only: the font is under Creative Market's licence, not an open one (OPEN-QUESTIONS, history) |
| 4 | Secrets | — | The git history was scanned on the laptop on 25 Oct and found clean (START-HERE E2). Not re-run here | — |

## Where it may still be readable

- **Old deploy permalinks.** Netlify keeps every deploy at `https://<deploy id>--badgerspill.netlify.app`. The
  current production deploy's permalink (`6ae4fdf8…`) answered **HTTP 200 to anyone** on 30 Oct 2026 (measured from
  the cloud). The project setting reads `requiresSSOTeamLogin: true` for `non_production` deploys (Netlify connector,
  30 Oct 2026); whether an old *production* deploy counts as non-production was not checked, so assume the 7–25 Oct
  deploys are readable at their permalinks (unverified).
- **Caches and archives.** Every answer has carried `X-Robots-Tag: noindex` since 7 Oct (`014af9c`), and
  `robots.txt` has asked every crawler to stay away since 10 Oct (`b73cb31`). Whether any search engine or archive
  kept a copy anyway was not checked.

## Decisions for the owner

| Decision | Options (recommended first) |
|---|---|
| A. What to do about rows 1–3 | **(Recommended) Accept and record.** Nothing secret or personal was found; the comments are internal notes. Costs nothing. · **Check, then decide.** Work through the checklist below first. · **Take the old deploys down.** Delete or lock the 7–25 Oct deploys in Netlify (how, and whether the plan allows it: unverified). |
| B. Old deploy permalinks from now on | **(Recommended) Leave as they are** until a deploy carries something that must not stay public. · **Protect them** with Netlify's deploy protection, if the plan offers it for production permalinks (unverified). |

## Checklist (if A is "Check, then decide")

1. In Netlify › badgerspill › Deploys, note the oldest and newest published deploy between 7 and 25 Oct 2026.
2. Open the newest one's permalink in a private window. If it loads without a Netlify sign-in, the older ones will too.
3. On that page, open **View source**: the comments in row 1 are visible there.
4. Search the web for `site:badgerspill.org` and for `badgerspill.netlify.app`; note any cached page from before 25 Oct.
5. Decide A and B above; a session records the ruling as a DECISIONS row and closes START-HERE E2.

## Sources

- `ops/artifact.mjs` (the allowlist and the forbidden list), `netlify.toml` at `dc869e3^` and at `dc869e3`.
- Measurements of 30 Oct 2026: `git log --diff-filter=A` over `site/` to `dc869e3^`; an address search over its files;
  `curl` of the current deploy permalink from the cloud container; the Netlify connector's `get-project`.
