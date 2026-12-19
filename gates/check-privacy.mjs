#!/usr/bin/env node
/* check-privacy.mjs — kit gate (REPORTS, NEVER BLOCKS).
   Usage: node check-privacy.mjs <dir>
   Sibling of check-secrets.mjs, ported from Public's ops/check.mjs gate 4
   ("nothing private in the repository", kit gap audit Public Gap 10):
   scans repository files (mjs/js/json/css/md/sql/toml/html/txt, excluding
   node_modules/.git) for real people's identifiers that must never ship
   in a site's source: email addresses outside the site's organisation,
   phone numbers outside a named public set, and staff profile paths.
   Only the SHAPES are ported from Public — every site fact (which domains,
   addresses, numbers and profile paths are public) is per-site config.

   Per-site configuration: <dir>/privacy-allowlist.json, all fields optional:
     {
       "emailDomains":    ["example-organisation.org"],
       "emailAddresses":  ["named-person@example.org"],
       "phoneNumbers":    ["<a public or crisis line, as dialled>"],
       "staffPathPrefixes": ["/about/our-team/"]
     }
   Placeholder addresses are always allowed (domains example.com /
   example.org / example.net and any *.example address), in both modes.

   When no privacy-allowlist.json exists, the gate says so and checks only
   the placeholder-safe subset: phone numbers (with no site numbers
   allowed, so any US-format number is reported) and staff profile paths
   (against the default prefixes below). The email check is skipped in
   that mode — without the site's domains there is no non-noisy way to
   tell an organisation address from a personal one. Staff paths use the
   Public shape — a team-directory prefix followed by a category and a
   person's slug — with the prefixes configurable above; the default
   prefixes are "/about/our-team/", "/our-team/", "/staff/" and "/team/".
   Reports locations and the flagged value's kind only for secrets-style
   safety: emails/phones ARE printed (as Public's gate prints them) so a
   human can judge them; this gate is for source trees, not shipped pages. */
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2] || ".";

const PLACEHOLDER_DOMAIN = /(^|\.)example\.(com|org|net)$|\.example$/i;
const DEFAULT_STAFF_PREFIXES = ["/about/our-team/", "/our-team/", "/staff/", "/team/"];
const STAFF_CATEGORIES = "(?:advisors|directors|general-staff|volunteers|members|staff|team)";

const allowlistFile = join(dir, "privacy-allowlist.json");
let allowlist = null;
if (existsSync(allowlistFile)) {
  try { allowlist = JSON.parse(readFileSync(allowlistFile, "utf8")); }
  catch (e) { console.log(`privacy-scan: ${allowlistFile} is not valid JSON — ${e.message}. Treating it as absent.`); }
}
const hasAllowlist = allowlist !== null;
const emailDomains = new Set((allowlist?.emailDomains || []).map((d) => String(d).toLowerCase()));
const emailAddresses = new Set((allowlist?.emailAddresses || []).map((d) => String(d).toLowerCase()));
const phoneDigits = new Set((allowlist?.phoneNumbers || []).map((d) => String(d).replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "")));
const staffPrefixes = hasAllowlist && Array.isArray(allowlist.staffPathPrefixes) ? allowlist.staffPathPrefixes : DEFAULT_STAFF_PREFIXES;
const staffRe = staffPrefixes.length
  ? new RegExp(`(?:${staffPrefixes.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})${STAFF_CATEGORIES}/[a-z][a-z0-9-]*`, "g")
  : null;

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
/* Public's shape: a separator is required between the number's parts, so a
   bare 10-digit string (an ID, a hash fragment) does not match. */
const PHONE_RE = /\b(?:\+?1[ -.]?)?\(?\d{3}\)?[ -.]\d{3}[ -.]\d{4}\b/g;
const phoneKey = (raw) => raw.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");

function walk(p, out = []) {
  const st = statSync(p);
  if (st.isDirectory()) { for (const e of readdirSync(p)) { if (e !== "node_modules" && e !== ".git") walk(join(p, e), out); } }
  else if (/\.(mjs|js|json|css|md|sql|toml|html|txt)$/.test(p)) out.push(p);
  return out;
}
const files = walk(dir);
const findings = [];
for (const f of files) {
  if (f === allowlistFile) continue;
  const lines = readFileSync(f, "utf8").split("\n");
  lines.forEach((line, i) => {
    if (hasAllowlist) {
      for (const m of line.matchAll(EMAIL_RE)) {
        const addr = m[0].toLowerCase();
        const domain = addr.split("@")[1] || "";
        if (PLACEHOLDER_DOMAIN.test(domain) || emailDomains.has(domain) || emailAddresses.has(addr)) continue;
        findings.push(`${f}:${i + 1} contains an email address outside the allowlist (${m[0]}) — real people's addresses do not belong in site source; use the organisation's public address or a placeholder.`);
      }
    }
    for (const m of line.matchAll(PHONE_RE)) {
      if (phoneDigits.has(phoneKey(m[0]))) continue;
      findings.push(`${f}:${i + 1} contains a phone number outside the allowlist (${m[0]}) — only numbers named in privacy-allowlist.json (public/crisis lines) belong in site source.`);
    }
    if (staffRe) for (const m of line.matchAll(staffRe)) findings.push(`${f}:${i + 1} contains a staff profile path (${m[0]}…) — individual staff profile paths do not belong in site source.`);
  });
}
console.log(`privacy-scan: checked ${files.length} file(s) in ${dir}.`);
if (!hasAllowlist) console.log(`privacy-scan: no privacy-allowlist.json in ${dir} — checked only the placeholder-safe subset (phone numbers and staff profile paths); the email check needs the site's allowlist. Add privacy-allowlist.json with emailDomains/emailAddresses/phoneNumbers/staffPathPrefixes to enable it.`);
else console.log(`privacy-scan: allowlist ${allowlistFile} applied (${emailDomains.size} domain(s), ${emailAddresses.size} address(es), ${phoneDigits.size} phone number(s), ${staffPrefixes.length} staff path prefix(es), plus placeholder addresses).`);
if (findings.length) { console.log(`FINDINGS (${findings.length}) — reported, not blocking:`); findings.forEach((x) => console.log("  - " + x)); }
else console.log("No findings.");
process.exit(0);
