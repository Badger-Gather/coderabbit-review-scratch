# 10 — Performance

Machine: macOS 26.5, Apple 10-core, 32 GiB (`00-progress.md` fingerprint). Meaningful problems only (his §15); micro-optimisations are omitted.

**Honesty about one number:** the route-change timings in `logs/walk-data-*.json` are ~652 ms across the board because they are dominated by `walk.mjs`'s **fixed settle wait**, not a real route-change measurement. So route speed is **not** measured here; the real signals are bundle size, DOM size, request count, and the boot composition, which are.

## The signals

| Signal | Measurement | Finding |
|---|---|---|
| Shipped bundle | `npm run build`: `4403 KB -> 2443 KB` after comment/demo/JSON stripping (`logs/build-0818.txt`). `app.js` alone is 2.1 MB uncompressed in `repo/`; the published copy strips the Mock and comments; the CDN gzips text (the dev rig mirrors this, `dev.mjs:145`). | **PERF-001:** one `app.js` is the whole app — no code splitting. Even gzipped it is the largest single asset a member downloads, and it is `no-cache` on `index.html` but the versioned bundle is `immutable` for a year, so a returning member re-downloads nothing until a deploy. The cost is the **first** load, not repeat loads. |
| Code splitting | None — one `app.js`; admin strings served separately by `adminText` (that is a *secrecy* split, not a perf one). The `ui/` layer and `pages/events.js` are separate files but all load on every page. | PERF-001 |
| Caching | `/assets/v/<sha256>/` `immutable` one year; `index.html` `no-cache`; `/api` `no-store` — **confirmed on the live edge** (GET headers this run). The versioning is sound: one byte changes → every versioned address moves at once. | **KEEP** — this is a genuinely good cache design. |
| Requests per page load | `boot` composes eight reads into **one** request and is stamp-conditional (5 statements when nothing changed, measured 1 Aug in the code). The search warm-up and `directory` ride the same boot. | **KEEP** — Q21's one-request boot is the strongest perf work in the system. |
| DOM size per route | Measured (`logs/walk-data-*.json`): `#/module/skills-guide` 3423 nodes, `#/admin/links` 2325, `#/admin/people` 1104, `#/admin/notice` 1008, `#/module/design-system` 981, `#/module/legal` 473. | **PERF-002 / RESP-002:** the heavy panes render every row/lesson with no virtualisation; on a low-end phone these are the slow screens. |
| Images | 81 in the fold; hero photos on the bands; the 41 Skills Guide images. Override/announcement images are Drive **links** (~60 chars) not base64 — a deliberate, good choice (`store.mjs` header); member photos are Drive links too. | Mostly good; the hero photos' file sizes are not audited here (owed — they are member content, not in the copy). |
| Font loading | `font-display: swap`, 182 KB woff2, self-hosted, `media="print" onload` non-blocking; the first paint uses the system fallback then swaps (`index.html:70-90`). First-paint work (13.1 s → 3.1 s) is documented in the code. | **KEEP** |
| Blocking resources | Eight `media="print" onload` stylesheets — none blocks the first paint; the critical shell CSS is inlined into `index.html` by the build. | **KEEP** |
| Third-party scripts | **None** confirmed — no analytics, no tag manager; the only third parties are the Instagram iframe (lazy) and `ipapi.co` at sign-in (fallback). | **KEEP** (matches rule 5). |
| Expensive filtering | The Resource Finder filters 304 items client-side per keystroke; the search overlay indexes every module on warm-up. At 304 items this is fine on the test machine; at scale it is the one client-side hot loop. | Inspected — not a problem at current size. |
| Re-renders | `$view.innerHTML = "…"` replaces the whole view on every navigation (legacy path); the new router/`pages/events.js` build nodes. Whole-view replace is cheap here (no framework diffing) but throws away focus/scroll (handled by the router's settle). | Inspected |
| Repeated queries | `boot` removed the seven-request page load; `hydrateReqs` patches client-side; `x-sql-count` (`BSI_COUNT_SQL=1`) exists but **cannot be set on a command here** (env-prefix denied), so the per-request statement count is **untested this run** — documented, not measured. | Owed |

## Findings

- **PERF-001 (P3, Inspected):** no code splitting — one `app.js`. Meaningful only for the first load; repeat loads are cached (`immutable`). Not worth splitting for its own sake given the cache design, unless the first-load time on a phone on campus wifi is measured and found wanting (owed — a real first-paint measurement on a throttled connection, which the code says was 3.1 s at last measure). A cleaner win is extracting the Mock (5,155 lines, 21.8% of `app.js`) from the shipped source, which the build already strips but which still bloats the repo file every session reads.
- **PERF-002 / RESP-002 (P2, Confirmed):** the heavy panes (2325/1104/981 nodes) need pagination or a virtualised list; there is no shared list/table component to hang that on (`11`).
- The per-request statement count (`x-sql-count`) is **not measured** this run (env-prefix denied); `boot`'s "5 statements unchanged" is from the code, corroborated by the design but not re-measured.

## Register rows
PERF-001, PERF-002 (=RESP-002). KEEP: the one-request boot, the immutable versioned cache, self-hosted non-blocking fonts, no third-party scripts. Owed (unresolved): a throttled first-paint measurement; a statement-count measurement.
