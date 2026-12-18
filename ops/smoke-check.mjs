#!/usr/bin/env node
/* Live smoke checks for Badger SPILL — run after a publish, or on their own at any time.
 *
 *   node ops/smoke-check.mjs [--base https://badgerspill.org]
 *
 * Every check reads the site the way a browser would: redirects are followed to the page
 * that actually answers, and the checks read that page's own headers and body. (The Assembly 10
 * publisher's live proof failed on a healthy deploy because it read the headers of the
 * /embed redirect instead of the /embed/ page at the end of it; these checks exist so that
 * class of mistake lives in one tested place, not in every publisher file.)
 *
 * One line per check, PASS or FAIL in plain words; exit 1 when anything fails.
 * Read-only: nothing here signs in, submits, or writes.
 */

const args = process.argv.slice(2);
const baseFlag = args.indexOf("--base");
const BASE = (baseFlag >= 0 ? args[baseFlag + 1] : "https://badgerspill.org").replace(/\/+$/, "");
const TIMEOUT_MS = 20000;

const results = [];
function report(ok, name, detail) {
  results.push({ ok, name });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name} — ${detail}`);
}

async function get(path, { headers = {} } = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(BASE + path, {
      redirect: "follow",
      signal: ctl.signal,
      headers: { "user-agent": "badger-spill-smoke-check", ...headers },
    });
    const body = await res.text();
    return { res, body };
  } finally {
    clearTimeout(timer);
  }
}

async function checkHealth() {
  const name = "Health";
  try {
    const { res, body } = await get("/api/health");
    let parsed = null;
    try { parsed = JSON.parse(body); } catch { /* handled below */ }
    if (res.status !== 200) return report(false, name, `the health route answered ${res.status}, not 200.`);
    if (!parsed || parsed.ok !== true) return report(false, name, "the health route did not answer ok.");
    if (!Array.isArray(parsed.behind) || parsed.behind.length > 0) {
      return report(false, name, `the site reports work behind: ${JSON.stringify(parsed.behind)}.`);
    }
    // No build is named here any more: the health route is answered to anyone, and answers to
    // anyone carry no build name (exposure fix 4, 30 November 2026). A publish proves which
    // build is live through Netlify's own deploy record, not through this check.
    report(true, name, "ok, nothing behind.");
  } catch (e) {
    report(false, name, `the health route could not be read (${e.message}).`);
  }
}

async function checkPage(path, name, mustContain) {
  try {
    const { res, body } = await get(path);
    if (res.status !== 200) return report(false, name, `${path} answered ${res.status}, not 200.`);
    if (!/text\/html/.test(res.headers.get("content-type") || "")) {
      return report(false, name, `${path} did not answer with a page.`);
    }
    if (mustContain && !body.includes(mustContain)) {
      return report(false, name, `${path} answered, but without "${mustContain}".`);
    }
    report(true, name, `${path} answers as a page.`);
  } catch (e) {
    report(false, name, `${path} could not be read (${e.message}).`);
  }
}

async function checkEmbed() {
  const name = "Embed page";
  try {
    // Deliberately requested WITHOUT the trailing slash, the way a publisher or a partner
    // site would first ask for it; the checks read the page the redirects land on.
    const { res, body } = await get("/embed");
    const finalPath = new URL(res.url).pathname;
    if (res.status !== 200) return report(false, name, `the embed page answered ${res.status}, not 200.`);
    if (finalPath !== "/embed/") return report(false, name, `the embed address landed on ${finalPath}, not /embed/.`);
    const csp = res.headers.get("content-security-policy") || "";
    if (!/frame-ancestors\s+\*/.test(csp)) {
      return report(false, name, "the embed page's framing rule does not open it to other sites (no frame-ancestors *).");
    }
    if (!body.includes("Submit a SPILL")) return report(false, name, "the embed page answered without the SPILL form.");
    const script = body.match(/assets\/js\/embed\.[a-f0-9]+\.js/)?.[0];
    if (!script) return report(false, name, "the embed page names no auto-height script.");
    const { body: scriptBody } = await get("/" + script);
    if (!scriptBody.includes("spill:resize")) {
      return report(false, name, "the embed page's auto-height script does not carry the resize message.");
    }
    report(true, name, "the embed page is served at /embed/, open to framing, with its auto-height script in place.");
  } catch (e) {
    report(false, name, `the embed page could not be read (${e.message}).`);
  }
}

await checkHealth();
await checkPage("/", "Homepage", "<title>Badger SPILL</title>");
await checkPage("/portal/", "Sign-in door (portal)", null);
await checkPage("/how-it-works/", "How It Works page", null);
await checkPage("/resources", "Resources page", null);
await checkPage("/status/", "Status page", null);
await checkEmbed();

const failed = results.filter((r) => !r.ok);
console.log("");
console.log(failed.length === 0
  ? `Smoke check: all ${results.length} checks passed at ${BASE}.`
  : `Smoke check: ${failed.length} of ${results.length} checks FAILED at ${BASE}: ${failed.map((f) => f.name).join(", ")}.`);
process.exit(failed.length === 0 ? 0 : 1);
