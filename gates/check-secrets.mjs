#!/usr/bin/env node
/* check-secrets.mjs — kit gate (REPORTS, NEVER BLOCKS).
   Usage: node check-secrets.mjs <dir>
   Scans front-end files (html/css/js/mjs/json, excluding node_modules/.git)
   for values that must never ship to a browser. Reports locations only —
   never prints the matched value.

   Coverage (widened 2026-12-08, kit gap audit Finding 15 / Public Gap 10):
   private-key blocks of any kind (RSA/EC/OpenSSH/PGP/DSA/plain), provider
   key shapes for the platforms this estate actually uses (Stripe, AWS,
   GitHub, Google API keys, Netlify), generic secret-named assignments in
   JS/JSON (the same key names builder/validate-config.mjs flags in
   site.config.json: secret/password/passwd/token/api-key/private-key/
   credential), bearer tokens, JWTs, and database connection strings with
   embedded credentials.

   Scoping notes (where a class is inherently noisy):
   - Generic assignments fire only on a QUOTED literal value of 8+
     characters that is not an obvious placeholder (example/placeholder/
     changeme/your-…/xxx/…/<…>/${…}/env reference/redacted). A variable
     reference or an environment lookup is the correct pattern and is
     never flagged.
   - Bearer tokens fire only on a literal token of 20+ token characters
     after "Bearer "; a templated value (Bearer ${…}) does not match.
   - Legacy Netlify tokens issued before the nf* prefixes have no fixed
     shape, so they are caught only by the generic-assignment rule when
     the variable is secret-named (e.g. NETLIFY_AUTH_TOKEN = "…"), and
     by the bearer rule in an Authorization header. A bare legacy token
     pasted with no context is not shape-detectable; that residual limit
     belongs in docs/QUALITY-GATES.md #8.
   - Connection strings fire only when a password is embedded
     (scheme://user:password@host); a credential-free URL is fine. */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2] || ".";

/* Placeholder values are documentation, not secrets. */
const PLACEHOLDER = /example|placeholder|changeme|change-me|your[-_ ]|x{3,}|\.\.\.|<[^>]*>|\$\{|process\.env|import\.meta|redacted|dummy|sample/i;

const PATTERNS = [
  [/-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/, "a private key block (any kind, including OpenSSH)"],
  [/\bsk_(?:live|test)_[A-Za-z0-9]{8,}/, "a Stripe secret-key shape"],
  [/\bAKIA[0-9A-Z]{16}\b/, "an AWS access-key shape"],
  [/\bghp_[A-Za-z0-9]{20,}/, "a GitHub token shape"],
  [/\bgithub_pat_[A-Za-z0-9_]{20,}/, "a GitHub fine-grained token shape"],
  [/\bAIza[0-9A-Za-z_-]{35}\b/, "a Google API key shape"],
  [/\bnf[pc oub]_[A-Za-z0-9_-]{20,}/, "a Netlify token shape (nf* prefix: personal/CLI/OAuth/app/build)"],
  [/\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/, "a JWT shape"],
  [/\bBearer\s+[A-Za-z0-9\-._~+/]{20,}={0,2}/, "a literal bearer token"],
  [/\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis|amqp):\/\/[^\s"'/:]+:[^\s"'/@]+@/, "a database connection string with an embedded password"],
];

/* Generic secret-named assignment: key name matches the config validator's
   secret-key set (builder/validate-config.mjs SECRET_KEY); the value must be
   a quoted literal, 8+ chars, and not a placeholder (filtered in the loop). */
const ASSIGNMENT = /["']?\b(secret|password|passwd|token|api[-_]?key|private[-_]?key|credential)["']?\s*[:=]\s*["']([^"']{8,})["']/gi;

function walk(p, out = []) {
  const st = statSync(p);
  if (st.isDirectory()) { for (const e of readdirSync(p)) { if (e !== "node_modules" && e !== ".git") walk(join(p, e), out); } }
  else if (/\.(html|css|js|mjs|json)$/.test(p)) out.push(p);
  return out;
}
const files = walk(dir);
const findings = [];
for (const f of files) {
  const lines = readFileSync(f, "utf8").split("\n");
  lines.forEach((line, i) => {
    for (const [re, what] of PATTERNS) if (re.test(line)) findings.push(`${f}:${i + 1} contains ${what} — remove it from front-end code; secrets live in the deployment environment, never in a shipped file.`);
    for (const m of line.matchAll(ASSIGNMENT)) {
      if (PLACEHOLDER.test(m[2])) continue;
      findings.push(`${f}:${i + 1} contains a ${m[1]} assignment with a literal value — remove it from front-end code; secrets live in the deployment environment, never in a shipped file.`);
    }
  });
}
console.log(`secret-scan: checked ${files.length} file(s) in ${dir}.`);
if (findings.length) { console.log(`FINDINGS (${findings.length}) — reported, not blocking:`); findings.forEach((x) => console.log("  - " + x)); }
else console.log("No findings.");
process.exit(0);
