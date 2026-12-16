/* One-off probe, 22 August 2026. Does `bootstrap` destroy before it validates?
 *
 * Claim under test (handoff item 4, restated): a `replace` call that is going to be REFUSED
 * still runs its five DELETEs first, so the account it was protecting is gone and nothing
 * replaces it.
 *
 * Run against a fresh local rig:
 *   node ops/dev.mjs --seed   (PORT=8901 BOOTSTRAP_SECRET=local-build-key)
 *   SITE=http://127.0.0.1:8901 node ops/_probe_bootstrap.mjs
 */
const SITE = process.env.SITE || "http://127.0.0.1:8901";
const KEY = process.env.BOOTSTRAP_SECRET || "local-build-key";
let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${detail ? "\n         " + detail : ""}`);
  ok ? pass++ : fail++;
};
async function api(action, payload = {}) {
  const res = await fetch(`${SITE}/api`, {
    method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action, ...payload }),
  });
  return res.json();
}

const TARGET = "builder@wisc.edu";
const GOOD = "local-demo-1";
const SHORT = "short";

/* 1 — the seed leaves one account; add a second so we sit exactly ON the ceiling, which is
       the state `replace` exists to serve. */
const made = await api("bootstrap", { secret: KEY, username: TARGET, name: "Build Account", password: GOOD, tier: "super" });
check("a second account can be created below the ceiling", made.ok === true, JSON.stringify(made));

const before = await api("login", { username: TARGET, password: GOOD });
check("that account can sign in before the refused call", before.ok === true, JSON.stringify(before).slice(0, 120));

/* 2 — a replace that MUST be refused: the password is five characters, the floor is eight. */
const refused = await api("bootstrap", { secret: KEY, username: TARGET, name: "Build Account", password: SHORT, replace: TARGET });
check("the replace call is refused", refused.ok === false, JSON.stringify(refused));

/* 3 — the whole question. Did the refusal take the account with it? */
const after = await api("login", { username: TARGET, password: GOOD });
check("THE ACCOUNT SURVIVES A REFUSED REPLACE", after.ok === true,
  after.ok ? "" : `it does not: ${JSON.stringify(after)} — the five DELETEs ran before the password was looked at`);

/* 4 — corroboration from the other side: if the delete ran, a slot came free under the
       ceiling, so a brand-new account can now be created that could not have been before. */
const slot = await api("bootstrap", { secret: KEY, username: "third@wisc.edu", name: "Third", password: GOOD, tier: "super" });
check("no slot came free under the ceiling", slot.ok === false,
  slot.ok ? "a third account was created, so the roster lost a row" : "");

console.log(`\n${pass} passed, ${fail} failed`);
