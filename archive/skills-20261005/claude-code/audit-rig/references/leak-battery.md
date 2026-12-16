# Leak battery — what the browser can see

Read when building the leak gate. Every item is a **pass/fail assertion against the built output**.
On failure: file, byte offset, matched text, redacted if credential-shaped. On success: **the corpus
size**, per Law 1 — *"0 comments in 1 file, 41,203 bytes scanned"* is a claim; *"0 findings"* is what
a check that never ran also prints.

Two design rules decide whether this gate works or lies:

- **Allowlist, do not blocklist, wherever the domain is closed.** "Every extension is on this list of
  nine" catches channels nobody has thought of; "no file matches these forty patterns" catches forty.
- **Parse, do not regex, for JavaScript.** `acorn` with `onComment` plus `acorn-walk`. A regex over
  minified JS matches `//` inside URLs and `/*` inside regex literals, and misses comments inside
  template literals. 130 KB, and it makes groups B, C and F exact instead of approximate.

A–F run against build output on every T1. G runs against the deployed site in the canary. H runs
once, before a repository goes public.

## A · File inventory

| # | Assertion |
|---|---|
| A1 | Every extension is on an allowlist — e.g. `{.html,.css,.js,.svg,.png,.jpg,.webp,.woff2,.ico,.txt,.xml,.json}` |
| A2 | Every path is on an expected-files manifest or matches an expected glob; zero unlisted |
| A3 | No `.git` component anywhere; `.git/HEAD`, `.git/config`, `.git/index` absent |
| A4 | No `.env`, `.env.*`, `.envrc`, `.netrc`, `.npmrc`, `.aws/*` |
| A5 | No `*.map` |
| A6 | No `*~`, `*.bak`, `*.old`, `*.orig`, `*.save`, `*.swp`, `*.swo`, `*.tmp`, `*.rej`, `#*#`, `.#*`, `*.copy`, `Copy of *`, `* (1).*`, `*.inc`, `*.dev`, `*.src` |
| A7 | No `.DS_Store`, `Thumbs.db`, `desktop.ini`, `__MACOSX` |
| A8 | No archives, databases or office documents unless individually allowlisted |
| A9 | No `*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.crt`, `id_rsa*`, `*.ppk`, `*.log` |
| A10 | `node_modules/` absent at any depth |
| A11 | No `*.md` except an explicit allowlist — default none |
| A12 | No dotfile or dot-directory except `.well-known/**` |
| A13 | Zero symlinks |
| A14 | No file over N MB; total output within ±20 % of the last known-good build |
| A15 | Source-only paths absent — build scripts, test directories, state documents, config |
| A16 | The PII allowlist, the demo data and the gate's own config are absent from the output |

## B · Comments and internal language

| # | Assertion |
|---|---|
| B1 | Zero `<!--` in shipped `.html` and `.svg`. The allowlist is **exact full comment strings**, and the check asserts `count(allowlisted) == count(total)` so a new comment fails even when it resembles an allowed one. Default allowlist: empty |
| B2 | Zero `<!--[if` / `<![endif]` — conditional comments survive `removeComments: true` |
| B3 | Zero `<!--#` — SSI-style comments survive the html-minifier default |
| B4 | Zero `<!--!` — bang comments survive the html-minifier default |
| B5 | acorn `onComment` over every shipped `.js` and inline `<script>` yields **zero comments** |
| B6 | Zero `/*` in shipped `.css` and inline `<style>`, including `/*!` |
| B7 | Zero case-insensitive matches for the internal-vocabulary list |
| B8 | The file holding the B7 list is excluded, and that exclusion resolves to **exactly one absolute path** |
| B9 | Zero `sodipodi:`, `inkscape:`, `<metadata`, `<rdf:`, `<dc:`, `<cc:`, `illustrator`, `Adobe` in shipped `.svg` |
| B10 | `exiftool -Artist -Creator -Software -GPS* -OwnerName -SerialNumber -OriginalFileName` empty for every raster image |
| B11 | Zero `<meta name="generator">`, `author`, `keywords` unless allowlisted |
| B12 | Zero internal `data-*`: `data-debug`, `data-internal`, `data-admin`, `data-test`, `data-testid`, `data-cy` |

**B7 vocabulary, as a starting list:** `TODO` · `FIXME` · `XXX` · `HACK` · `WIP` · `DO NOT SHIP` ·
`DO NOT PUBLISH` · `internal only` · `internal use` · `draft` · `placeholder` · `lorem ipsum` ·
`dummy` · `test data` · `deprecated` · `localhost` · `127.0.0.1` · `0.0.0.0` · `ngrok` · `staging` ·
every maintainer's name · every state-document filename · every test-file name · retired
technology names · phase and ticket identifiers.

Two carve-outs to write **as carve-outs** rather than deleting from the list: words like "draft"
are legitimate inside content an author wrote and the site transcribes verbatim — scope B7 to
exclude that content and say so. And **provenance and honest-limit statements stay**: *"3 of 59
sections revised by the organisation"* is provenance, not an unfinished-work marker; *"this section
is a draft"* is a confession and goes.

## C · Source maps, debug code, minification

| # | Assertion |
|---|---|
| C1 | Zero `sourceMappingURL` anywhere |
| C2 | Zero `sourceURL=` |
| C3 | Zero `data:application/json;base64,` in a `//#` or `/*#` comment context — inline maps are the dangerous case, no separate file to spot |
| C4 | Zero `*.map` (= A5) |
| C5 | Zero `DebuggerStatement` nodes |
| C6 | Zero `MemberExpression` whose object is `console`, **plus** raw `"console"` / `'console'` string checks |
| C7 | Zero calls to `alert`, `confirm`, `prompt`, `eval`, the `Function` constructor, `document.write` |
| C8 | Zero `/* @__PURE__ */`, `__webpack`, `__vite`, `process.env.` |
| C9 | Zero inline `on[a-z]+=` handler attributes |
| C10 | Zero `javascript:` URLs |
| C11 | Minification ran: re-running the minifier changes size by under 5 % |
| C12 | Zero `webpack://`, `vite://`, `/home/`, `/Users/`, `C:\`, `/var/task/` |

**Verified invocations** — these were checked by running the tools, not by reading their docs, and
the documented defaults leak.

```js
// html-minifier-terser: ignoreCustomComments defaults to [/^!/, /^\s*#/] and MUST be emptied
await minify(html, {
  removeComments: true,
  ignoreCustomComments: [],
  minifyJS:  { format: { comments: false },
               compress: { drop_console: true, drop_debugger: true, toplevel: true },
               mangle: { toplevel: true } },
  minifyCSS: true, collapseWhitespace: true, removeScriptTypeAttributes: true,
})
```
Conditional comments survive even with `ignoreCustomComments: []` — html-minifier treats them as
structural. Assert zero (B2).

```js
// terser: without toplevel, unreferenced top-level functions AND their strings survive
{ format: { comments: false },
  compress: { drop_console: true, drop_debugger: true, passes: 2, toplevel: true },
  mangle: { toplevel: true }, sourceMap: false }
```
`drop_console` deletes the call **and its arguments** — `console.log(sideEffect())` never runs
`sideEffect()`. Never put logic inside a log call.

```
esbuild in.js --bundle --minify --drop:console --drop:debugger --legal-comments=none
```
`legalComments` defaults to **`eof` when bundling**: a `/*! INTERNAL */` comment does not vanish, it
moves to the last line of the file. `none` is mandatory. `linked`/`external` write a `.LEGAL.txt`,
which is also a shipped file and also a leak channel.

CSS: cssnano's default preset **keeps** `/*! */` — needs `discardComments: { removeAll: true }`.
Lightning CSS strips all comments including `/*! */` even with `minify: false`.

**`/*!`, `@license` and `@preserve` are the one category every tool protects by default**, which
makes "an internal note somebody marked important" the highest-probability surviving comment in any
build. Real licence obligations go in one `/licenses.txt` linked from the footer; strip everything
else.

## D · Secrets

| # | Assertion |
|---|---|
| D1 | `gitleaks dir "$OUT" --no-banner --redact --exit-code 1` exits 0 |
| D2 | `gitleaks git . --log-opts="--all --full-history" --no-banner --redact --exit-code 1` exits 0 |
| D3 | `trufflehog filesystem "$OUT" --results=verified,unknown --no-verification --fail` exits non-183 |
| D4 | For every environment-variable key, its **literal value** appears nowhere in the output (skip values ≤ 4 chars and booleans) |
| D5 | Zero credential shapes: `AKIA[0-9A-Z]{16}`, `ASIA[0-9A-Z]{16}`, `AIza[0-9A-Za-z_\-]{35}`, `gh[pousr]_[A-Za-z0-9]{36,}`, `github_pat_[A-Za-z0-9_]{80,}`, `sk-[A-Za-z0-9]{20,}`, `xox[baprs]-`, `-----BEGIN [A-Z ]*PRIVATE KEY-----`, JWT `eyJ…\.eyJ…\.`, `npm_[A-Za-z0-9]{36}` |
| D6 | Zero connection strings: `postgres(ql)?://`, `mysql://`, `mongodb(\+srv)?://`, `redis://`, `amqp://`, and generic `://[^/\s:@]+:[^/\s:@]+@` |
| D7 | Zero `Authorization:\s*(Bearer\|Basic)\s+\S` literals |
| D8 | Every `https?://host` and every `fetch`/`src`/`href` target host is on an allowlist |
| D9 | The host's own secret scanning is not disabled by an environment flag, and any omit-paths list is on a reviewed allowlist |
| D10 | `.gitignore` covers `.env*`, `node_modules`, private material, deploy credentials; `git ls-files` returns zero matching paths |

**Command names changed and most tutorials are stale.** gitleaks v8.19+ renamed
`detect`/`protect` → `git`/`dir`/`stdin`. trufflehog replaced `--only-verified` with
`--results=verified,unknown`, and `--fail` exits **183**, not 1 — check for non-zero.

**Run the scanners on sources as well as output.** Minified output is entropy soup and generates
noise (base64 images, hashes, lockfile integrity strings, UUIDs); the source is where a secret is
legible and a hit is real.

**History matters more than the tree once a repository goes public.** A secret deleted in commit 40
is still in commit 12 and in every clone.

Suppression, in order: a **baseline file** of accepted findings · fingerprint ignore-files · inline
allow comments · config allowlists. Prefer the baseline — it is dated and reviewable.

## E · Personal information

| # | Assertion |
|---|---|
| E1 | Zero strings from the private real-people list appear in the output — names, emails, phones, in all orderings (`First Last`, `Last, First`, `flast`, `first.last`), case-insensitive, punctuation-normalised |
| E2 | Every email is on the published-org allowlist or ends `@example.org`/`.com`/`.net`/`.invalid` |
| E3 | Zero emails at personal or institutional domains |
| E4 | Every phone is the allowlisted org line or in the reserved fictional `555-01xx` range |
| E5 | Every named-entity `PERSON` extracted from the output is on the fictional-demo allowlist *(optional; Presidio or equivalent)* |
| E6 | Zero ID shapes, DOB shapes, government-identifier shapes, street-address shapes |
| E7 | Zero trademark and mascot strings; no shipped image's SHA-256 on the banned-image hash list |
| E8 | The E1/E5 allowlist files resolve **outside** the publish directory and outside the public tree — assert the resolved path, do not assume it |

**E1 is the only zero-false-positive check here. Build it first.** It inverts the problem from
"find the bad name" (unbounded) to "prove nothing from this list shipped" (bounded).

E5 inverts it the other way and is worth the setup on a content-heavy site: *extract every PERSON
entity; assert the set is a subset of the approved fictional list.* It over-triggers on product
names, place names and headings — which is fine, because each is added once, deliberately, by a
human.

**Give demo data a marker the checker can key on**: all demo emails at one `@example.org` domain,
all demo phones in `555-01xx`, all demo names from one committed list. Then E2 and E4 are single
mechanical assertions instead of judgement calls.

**Three self-reference traps, all real:**

1. The scanner's own pattern file flags itself. Exclude by **absolute path**, and assert the
   exclusion is exactly one directory.
2. A comment explaining a check carries an example value, ships, is correctly flagged, and gets
   allowlisted to make the build green. **Never write an example personal value anywhere** — RFC 2606
   reserves `.invalid` and `.example`, and 555-0100 through 555-0199 exist for exactly this.
3. The fictional-name allowlist gets swept into the publish directory by a wildcard build step,
   publishing the demo roster. That is A16.

## F · Tier and data leakage

| # | Assertion |
|---|---|
| F1 | Every string in `admin-vocabulary.json` — privileged labels, routes, action names, tier names above ordinary — is **absent** from every artifact served at ordinary tier and below |
| F2 | Extract all string literals from the ordinary-tier bundle (AST `Literal` + `TemplateLiteral`, plus HTML text nodes and attribute values), intersect with the vocabulary, assert empty |
| F3 | Zero elements carry `class` or `data-*` matching `admin`, `staff`, `internal`, `debug`, `tier-` |
| F4 | Of the router's action names, only those at or below the ordinary tier appear in the ordinary bundle |
| F5 | Every static `.json` in the output contains only keys on the published-fields allowlist; explicitly zero `email`, `phone`, `password`, `hash`, `token`, `notes`, `internal`, `dob`, `address` as object keys |
| F6 | Every static `.json`'s row count equals the expected published count |
| F7 | Zero commented-out or unreachable route definitions in the client router |

**Why this is real even with correct server enforcement.** The server stops the *action*. It does
nothing about the *information*. A bundle containing `"Suspend account"`, `/admin/upload`, and every
backend action name with its tier is a complete feature map and a target list, handed over free.
OWASP Top 10:2025 A01 names "client-side enforcement" and "forced browsing to privileged pages" as
vulnerabilities in their own right.

There is also a plainer version that often matters more: an admin-only note reading *"flag this
person for follow-up"* being readable by that person is a trust problem, not a hacking problem.

**Hiding versus not sending — only the third is safe:**

| Level | Mechanism | What DevTools shows |
|---|---|---|
| Hidden | `display:none`, `hidden`, `aria-hidden`, off-screen | Everything. One CSS toggle away |
| Conditionally rendered | JS builds the DOM only if the tier matches | The strings and the branch are in the bundle. Flip the variable in the console |
| **Not sent** | A different artifact per tier; privileged strings live in the API response | Nothing |

For a single-file build this means **emitting more than one file**: the ordinary document, and the
privileged surface behind a gated fetch with its strings in the response rather than the static
file. That is an architectural change, not a config flag, and it is the honest answer.

Server side: cherry-pick response fields per tier. Never `SELECT *` → `JSON.stringify(row)`. With
many endpoints this is one shared response-shaping helper taking a tier and a field allowlist, not
N hand-written serialisations.

F2's nice property is that it is a set difference, so it produces exact evidence — *"the string
`roster-upload` appears in `index.html` at byte 41,203 and this tier cannot use it"* — rather than a
judgement.

## G · Live checks, post-deploy

| # | Assertion |
|---|---|
| G1 | `strict-transport-security` present, `max-age` ≥ 31536000 (many hosts do **not** send this by default) |
| G2 | `x-content-type-options: nosniff` |
| G3 | `referrer-policy` ∈ {`no-referrer`, `strict-origin-when-cross-origin`, `same-origin`} |
| G4 | `content-security-policy` present with `object-src 'none'`, `base-uri`, `frame-ancestors`, `form-action` |
| G5 | CSP `script-src` has no `'unsafe-inline'` without a hash or nonce, no `'unsafe-eval'`, no bare `*`, no `data:` |
| G6 | `x-frame-options: DENY` **or** CSP `frame-ancestors 'none'` — ship both |
| G7 | `permissions-policy` present, denying camera, microphone, geolocation, payment, usb |
| G8 | Absent: `expect-ct`, `feature-policy`, `public-key-pins`, `x-powered-by`, `x-aspnet-version`, `x-generator` |
| G9 | `x-xss-protection` absent or exactly `0` — **fail on `1; mode=block`**, the value in almost every copied snippet, which introduced its own vulnerabilities |
| G10 | **Function / serverless responses carry the same header set.** Static-host header config usually does **not** cover them — assert against a real API response, never the HTML |
| G11 | Authenticated JSON responses carry `cache-control: no-store` |
| G12 | `GET /.git/HEAD`, `/.git/config`, `/.env`, config files, state documents, `/_headers`, `/_redirects` each return 404 |
| G13 | For every `.js` and `.css` URL the page loads, `GET <url>.map` returns 404 |
| G14 | No directory returns a body containing `Index of` or `Directory listing` |
| G15 | `robots.txt` has zero `Disallow` paths not already publicly linked — never advertise a private path |
| G16 | `sitemap.xml` lists zero private URLs |
| G17 | Signed-out requests to every action return 401/403 — never 200, never 500 |
| G18 | No error body matches a stack-frame pattern: `\bat \w+ \(`, `\.mjs:\d+`, `\.js:\d+:\d+`, `/var/task/`, `node_modules`, `ECONNREFUSED`, `pg_`, `relation .* does not exist`, `syntax error at or near`, `duplicate key value` |
| G19 | Every error body's key set ⊆ `{error, message, code}` and its `message` is on a fixed allowlist of human strings |
| G20 | Every link in the shipped HTML resolves (200/3xx) and every external host is on the allowlist |

**The CSP question a single-file or inline-heavy build forces.** Nonces need per-request server
templating, which a static file on a CDN does not have — so **hashes are the correct tool for static
content**, computed at build time and emitted into the CSP. Two hard caveats: hashes cover
`<script>` and `<style>` **elements only**, never inline `on*=` handlers or `javascript:` URLs, so
**C9 must land before the CSP work, not after**; and a hash-based CSP must be regenerated on every
content change, so the computation lives in the build script and never in a hand-maintained config.

Free external graders for a manual pre-launch look: **MDN HTTP Observatory** (moved from
`observatory.mozilla.org`, which was sunset in September 2024; the new one dropped the
X-XSS-Protection test and added Cross-Origin-Resource-Policy), and `securityheaders.com` (grading
relaxed 8 November 2023 — `unsafe-inline` in `style-src` no longer caps A+). Both are point-in-time
and cannot see behind a sign-in.

## H · Before a repository goes public — run once

| # | Assertion |
|---|---|
| H1 | `gitleaks git . --log-opts="--all --full-history"` exits 0 |
| H2 | `git log --all --format='%ae%n%ce' \| sort -u` yields only allowlisted addresses |
| H3 | `git log --all --format='%s%n%b'` contains zero B7 matches |
| H4 | `git log --all --diff-filter=A --name-only` lists zero private paths — private files were **never committed**, not merely removed |
| H5 | Group E runs over the full history, not just HEAD |
| H6 | The host's secret scanning and push protection are enabled |

If history is dirty, the honest fix is a fresh repository with a single initial commit. Rewriting
with `filter-repo` works but leaves the old objects in every existing clone and fork.
