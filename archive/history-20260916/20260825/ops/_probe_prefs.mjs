/* Does the live site hand back a person's stated preferences when they sign in?

   THIS IS THE ONE THING THE WALKTHROUGH ROUND COULD NOT PROVE. The fix is two client
   lines — the sign-in handler now keeps `prefs`, and `loadServerData()` now reads them
   off `boot` — and both were verified only against the Mock. The server has always
   returned them (netlify/functions/api.mjs sessionPayload and boot). This asks the real
   one, so "the server was always right" stops being a reading of the source.

   READ ONLY. It signs in and calls `boot`. It never calls savePref, never writes a
   preference, and never changes anything about the account. Signing in does add one row
   to the sign-in log, exactly as opening the site does.

   RUN IT ON YOUR OWN MAC. The site refuses sign-in from outside the US (the anti-phishing
   rule), so this cannot answer honestly from a cloud container.

     SITE=https://home.badgersupports.org \
     BSI_USER=you@wisc.edu BSI_PASS='...' \
     node ops/_probe_prefs.mjs

   Exit 0 means the two lines will work in production. Exit 1 means they will not, and the
   patch should not be pushed until the reason is understood.                             */

const SITE = (process.env.SITE || "https://home.badgersupports.org").replace(/\/+$/, "");
const API  = SITE + "/api";
const USER = process.env.BSI_USER || "";
const PASS = process.env.BSI_PASS || "";

if (!USER || !PASS) {
  console.error("set BSI_USER and BSI_PASS — this needs a real account to ask about.");
  process.exit(2);
}

let COOKIE = "";
async function call(action, payload) {
  const res = await fetch(API, {
    method: "POST",
    headers: Object.assign({ "Content-Type": "text/plain;charset=utf-8" },
                           COOKIE ? { Cookie: COOKIE } : {}),
    body: JSON.stringify(Object.assign({ action }, payload || {})),
  });
  /* The session is an httpOnly cookie set beside the reply; `token` in the body is a
     placeholder the server ignores. node's fetch keeps no jar, so carry it by hand. */
  const set = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  if (set.length) COOKIE = set.map(c => c.split(";")[0]).join("; ");
  return res.json();
}

const bad = [];
const say = (ok, line) => { console.log((ok ? "  ok   " : "  FAIL ") + line); if (!ok) bad.push(line); };

console.log("asking " + API + " about " + USER + "\n");

const inn = await call("signIn", { username: USER, password: PASS });
if (!inn || !inn.ok) {
  console.error("sign-in refused: " + ((inn && inn.error) || "no answer") +
                "\n(run this from your own machine — the site refuses sign-in from outside the US)");
  process.exit(1);
}

const p1 = inn.prefs;
say(p1 !== undefined, "sign-in returns a `prefs` field");
say(p1 && typeof p1 === "object" && !Array.isArray(p1), "it is an object");
console.log("       sign-in prefs: " + JSON.stringify(p1));

const boot = await call("boot", { stamps: {} });
say(boot && boot.ok, "boot answered");
const p2 = boot && boot.prefs;
say(p2 !== undefined, "boot returns a `prefs` field");
say(p2 && typeof p2 === "object" && !Array.isArray(p2), "it is an object");
console.log("       boot prefs:    " + JSON.stringify(p2));

say(JSON.stringify(p1 || {}) === JSON.stringify(p2 || {}),
    "the two agree — one fact, two readers");

/* What the walkthrough itself will read, if this account has ever finished one on the
   old build. An empty object is not a failure: it means this account has no stored
   preference yet, which is the normal state before anything is saved. */
const keys = Object.keys(p2 || p1 || {});
console.log("\n       keys this account has stored: " + (keys.length ? keys.join(", ") : "(none yet)"));
if (keys.indexOf("tourSeen") > -1)   console.log("       tourSeen  = " + JSON.stringify(p2.tourSeen) + "  ← the walkthrough flag, and it survived");
if (keys.indexOf("homeLayout") > -1) console.log("       homeLayout is stored too — the arranged front page the old sign-in was discarding");

console.log("\n" + (bad.length ? bad.length + " failed — do not push the walkthrough patch yet."
                               : "all checks passed — the two client lines will do what they claim in production."));
process.exit(bad.length ? 1 : 0);
