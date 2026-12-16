#!/usr/bin/env node
/* Live smoke checks for Badger Supports Connect — run after a publish, or on their own.
 *
 *   node ops/smoke-check.mjs [--base https://home.badgersupports.org]
 *
 * Connect is a signed-in app: since the exposure fix of 30 November 2026 the signed-out
 * home page is the sign-in door alone, and the application bundle is served only to a
 * live session. The checks a signed-out read can prove are therefore the door's own:
 * the home page answers with the app shell, the door script the page names serves, the
 * module registry serves at the version the page's own references carry, the sign-in
 * door is on the page, and the application bundle refuses a stranger. (The earlier
 * version of this script looked for the application bundle on the home page; after
 * the door change that proof could only fail, and it false-alarmed the Assembly 2
 * publish of 30 November 2026 — the checks now read the door's references instead.)
 * Every check follows redirects and reads what a browser would receive — the property
 * whose absence let a hand-written publisher check fail a healthy SPILL deploy on
 * 28 November 2026; publishers call this script instead of carrying their own proof lines.
 *
 * One line per check, PASS or FAIL in plain words; exit 1 when anything fails.
 * Read-only: nothing here signs in or writes.
 */

const args = process.argv.slice(2);
const baseFlag = args.indexOf("--base");
const BASE = (baseFlag >= 0 ? args[baseFlag + 1] : "https://home.badgersupports.org").replace(/\/+$/, "");
const TIMEOUT_MS = 20000;

const results = [];
function report(ok, name, detail) {
  results.push({ ok, name });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name} — ${detail}`);
}

async function get(path) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(BASE + path, {
      redirect: "follow",
      signal: ctl.signal,
      headers: { "user-agent": "connect-smoke-check" },
    });
    return { res, body: await res.text() };
  } finally {
    clearTimeout(timer);
  }
}

let shell = null;
try {
  const { res, body } = await get("/");
  if (res.status === 200 && /text\/html/.test(res.headers.get("content-type") || "")
      && body.includes("<title>Badger Supports Connect</title>")) {
    shell = body;
    report(true, "Homepage", "the home page answers with the Connect app shell.");
  } else {
    report(false, "Homepage", `the home page answered ${res.status} without the Connect app shell.`);
  }
} catch (e) {
  report(false, "Homepage", `the home page could not be read (${e.message}).`);
}

const version = shell?.match(/assets\/v\/(v[0-9a-f]+)\//)?.[1] || null;
const doorPath = shell?.match(/assets\/js\/door\.js/)?.[0] || null;
if (!version || !doorPath) {
  report(false, "Door bundle", "the home page names no door script to check.");
  report(false, "Module registry", "the home page names no bundle version to check the registry against.");
  report(false, "Sign-in door", "the home page shell was not available to check for the sign-in door.");
  report(false, "App bundle held back", "the home page shell was not available to check the app bundle against.");
} else {
  try {
    const { res, body } = await get("/" + doorPath);
    if (res.status === 200 && body.length > 1000) {
      report(true, "Door bundle", `the door script the home page names serves (${body.length} bytes).`);
    } else {
      report(false, "Door bundle", `the door script answered ${res.status} at ${doorPath}.`);
    }
  } catch (e) {
    report(false, "Door bundle", `the door script could not be read (${e.message}).`);
  }

  try {
    const { res, body } = await get(`/modules/registry.json?v=${version}`);
    let parsed = null;
    try { parsed = JSON.parse(body); } catch { /* handled below */ }
    if (res.status === 200 && parsed && typeof parsed === "object") {
      report(true, "Module registry", "the module registry the shell names serves as JSON.");
    } else {
      report(false, "Module registry", `the module registry answered ${res.status} without usable JSON.`);
    }
  } catch (e) {
    report(false, "Module registry", `the module registry could not be read (${e.message}).`);
  }

  if (/Sign in/.test(shell)) {
    report(true, "Sign-in door", "the sign-in door is on the home page.");
  } else {
    report(false, "Sign-in door", "the home page shell carries no sign-in door.");
  }

  try {
    const { res } = await get("/assets/js/app.js");
    if (res.status === 403) {
      report(true, "App bundle held back", "the application bundle refuses a signed-out read, as the door arrangement intends.");
    } else {
      report(false, "App bundle held back", `the application bundle answered ${res.status} to a signed-out read; 403 is expected.`);
    }
  } catch (e) {
    report(false, "App bundle held back", `the application bundle could not be probed (${e.message}).`);
  }
}

const failed = results.filter((r) => !r.ok);
console.log("");
console.log(failed.length === 0
  ? `Smoke check: all ${results.length} checks passed at ${BASE}.`
  : `Smoke check: ${failed.length} of ${results.length} checks FAILED at ${BASE}: ${failed.map((f) => f.name).join(", ")}.`);
process.exit(failed.length === 0 ? 0 : 1);
