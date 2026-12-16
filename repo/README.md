# Badger Supports Intranet

Members' site for Badger Supports: reference material, training with per-person
progress tracking, links, and an admin panel. Static site served by Netlify from `public/`, one
Netlify Function at `POST /api`, and a Netlify DB (Neon Postgres) as the system of record.
Corrected 4 August 2026 — this line described GitHub Pages, Apps Script and a Google Sheet,
all three retired on 30 July 2026.

- Adding a module: `docs/ADDING-MODULES.md`
- Admin guide: `docs/ADMIN-GUIDE.md`
- Backend: one Netlify Function at `POST /api` — the actions in the build package's
  `netlify/actions/`, against Neon Postgres. Corrected 10 December 2026 — this list
  named `apps-script/Code.gs` as the backend and pointed at `docs/GO-LIVE-CHECKLIST.md`
  and `docs/SHEET-STRUCTURE.md`; the Apps Script backend was retired on 30 July 2026
  and both documents were cut from `repo/` on 18 August 2026.
- Modules: `modules/registry.json` (+ one JSON per module)
- Working rules for anyone (or anything) changing this repo: `CLAUDE.md`

With `API_URL` blank in `assets/js/config.js`, the site runs in demo mode
(mock accounts, progress in this browser only).

## Before you commit

```bash
python3 tools/validate_content.py .    # must print 0 P1
python3 scripts/fold_preview.py . /tmp/preview.html
```

The content gate checks that the registry, the module JSON files, the images on disk and the
renderers in `app.js` all agree. **Nothing runs it automatically.** Corrected 16 September 2026:
this line said it ran on every pull request, and it never has. `repo/.github/workflows/validate.yml`
is the workflow that would have, and it sits under `repo/`, where GitHub Actions never looks —
workflows load only from `.github/workflows/` at the repository root. CI now lives there, in
`.github/workflows/checks.yml`, and it runs tier 1 rather than this gate. Run this one by hand.
`tools/cal_validate.py` proves the gate can still fail — run it if you change the gate.

## Licence

Code is MIT (`LICENSE`). **Content, photographs and illustrations are not** — see `NOTICE.md`
before reusing anything from `modules/` or `assets/img/`.

The repo is public; the login gates the experience, not the files.
No member data or sensitive material belongs in this repo.
