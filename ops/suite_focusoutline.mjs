/* ops/suite_focusoutline.mjs — THE FOCUS OUTLINE CHOICE, AGAINST THE REAL ROUTER
 * (30 November 2026, migration 078).
 *
 * What is proved here, through the function's own entry point, every person fictional:
 *   1 · THE DEFAULT IS OFF. A person who has never touched the switch reads
 *       focusOutline:false from `me`, from `boot`, and in the sign-in answer's user —
 *       the three answers the shell stands body.focus-outline-on from.
 *   2 · THE WRITE IS THE PERSON'S OWN. Signed out, me.focusOutline.set is refused.
 *       Signed in, it takes no username: the choice it writes is the caller's row, and
 *       no body field can aim it at anyone else.
 *   3 · THE CHOICE STICKS. Set on, a fresh `me` and a fresh `boot` answer true, and a
 *       new sign-in answers it in the user — the choice is on the row, not the session.
 *       Set off again, every answer returns to false.
 *   4 · THE CHOICE IS PER PERSON. A second member stands at false throughout, and
 *       neither member's setting moves the other's answer.
 *
 *   node ops/dev.mjs --seed    then    SITE=http://127.0.0.1:8888 node ops/suite_focusoutline.mjs
 * Prints "N passed, M failed" — the stdout is the result. Through ops/check.mjs it is
 * pointed at a throwaway database of its own.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const SITE = process.env.SITE || "http://127.0.0.1:8888";
const { refuseNonLocal } = await import("./target.mjs");
refuseNonLocal(SITE, "re-seed the member accounts with `bootstrap … replace: true` and set the focus outline choice");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
if (process.env.BOOTSTRAP_SECRET) fx.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET;
if (process.env.DEMO_PASSWORD) fx.DEMO_PASSWORD = process.env.DEMO_PASSWORD;
/* THE RIG'S TWO ACCOUNTS, counted the way bootstrap counts. The seeded rig already
 * holds one account (director@wisc.edu) and bootstrap refuses once two exist, so the
 * first member REPLACES the seeded account — the pattern suite_safetyexit.mjs runs —
 * and the second is the one new account the ceiling leaves room for. Both stand as
 * plain members here: the choice's actions are tier `user`, and a director's row
 * would prove nothing a member's does not. */
const FIRST = "director@wisc.edu";
const SECOND = "focusoutline-second@wisc.edu";
const FIRST_PW = "focusoutline-First1";
const SECOND_PW = "focusoutline-Second1";

async function post(jar, action, payload = {}) {
  const res = await fetch(`${SITE}/api`, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8", ...(jar.c ? { cookie: jar.c } : {}) },
    body: JSON.stringify({ action, ...payload }),
  });
  const sc = res.headers.get("set-cookie") || "";
  const m = /bsi_sess=([^;]*)/.exec(sc);
  if (m) jar.c = `bsi_sess=${m[1]}`;
  return res.json();
}
const jarFor = () => ({ c: "" });

async function member(username, password, name) {
  const jar = jarFor();
  await post(jar, "bootstrap", { secret: fx.BOOTSTRAP_SECRET, username, password,
                                 name, tier: "member", replace: true });
  const login = await post(jar, "login", { username, password });
  if (!login.ok) return { jar, login };
  /* The CF-5 gate (30 November 2026): an account still on its starting password is
     refused every other action until it chooses its own. The remedy is the one
     suite_safetyexit.mjs takes — changePassword with next = current clears the
     flag and the session stands. The password itself does not change, so the
     sign-ins below keep using it. */
  await post(jar, "changePassword", { current: password, next: password });
  if ((await post(jar, "noticeState")).outstanding) await post(jar, "acceptNotice");
  return { jar, login };
}

async function main() {
  console.log(`\nThe focus outline choice, against the real router\n${"=".repeat(64)}`);

  const a = await member(FIRST, FIRST_PW, "Focus First");
  const b = await member(SECOND, SECOND_PW, "Focus Second");
  check("could sign in as both seeded members", !!(a.login && a.login.ok && b.login && b.login.ok),
    JSON.stringify({ a: a.login && a.login.ok, b: b.login && b.login.ok }));
  if (!(a.login && a.login.ok && b.login && b.login.ok)) return;

  /* ---- 1 · the default is off ---- */
  console.log("\nThe default");
  check("the sign-in answer carries the choice, off",
    a.login.user && a.login.user.focusOutline === false, JSON.stringify(a.login.user || {}).slice(0, 200));
  const meA0 = await post(a.jar, "me", {});
  check("a fresh member's me answers focusOutline false",
    meA0.ok === true && meA0.focusOutline === false, JSON.stringify(meA0).slice(0, 200));
  const bootA0 = await post(a.jar, "boot", { stamps: {} });
  check("a fresh member's boot answers focusOutline false",
    bootA0.ok === true && bootA0.focusOutline === false, JSON.stringify({ focusOutline: bootA0.focusOutline }));

  /* ---- 2 · the write is the person's own ---- */
  console.log("\nWho may write it");
  const out = jarFor();
  const refused = await post(out, "me.focusOutline.set", { on: true });
  check("signed out, the write is refused", refused.ok === false, JSON.stringify(refused).slice(0, 200));
  const aimed = await post(a.jar, "me.focusOutline.set", { on: true, username: SECOND });
  check("a body naming someone else still writes only the caller's row",
    aimed.ok === true && aimed.focusOutline === true, JSON.stringify(aimed).slice(0, 200));
  const meB0 = await post(b.jar, "me", {});
  check("the named member's answer did not move", meB0.focusOutline === false,
    JSON.stringify({ focusOutline: meB0.focusOutline }));

  /* ---- 3 · the choice sticks ---- */
  console.log("\nSticking");
  const meA1 = await post(a.jar, "me", {});
  check("a fresh me answers true after the set", meA1.focusOutline === true);
  const bootA1 = await post(a.jar, "boot", { stamps: {} });
  check("a fresh boot answers true after the set", bootA1.focusOutline === true);
  const relogin = await post(jarFor(), "login", { username: FIRST, password: FIRST_PW });
  check("a new sign-in answers the choice in the user",
    relogin.ok === true && relogin.user && relogin.user.focusOutline === true,
    JSON.stringify(relogin.user || {}).slice(0, 200));
  const off = await post(a.jar, "me.focusOutline.set", { on: false });
  check("setting it off answers false", off.ok === true && off.focusOutline === false);
  const meA2 = await post(a.jar, "me", {});
  check("me answers false again", meA2.focusOutline === false);

  /* ---- 4 · per person ---- */
  console.log("\nPer person");
  await post(a.jar, "me.focusOutline.set", { on: true });
  await post(b.jar, "me.focusOutline.set", { on: true });
  await post(b.jar, "me.focusOutline.set", { on: false });
  const meA3 = await post(a.jar, "me", {});
  const meB3 = await post(b.jar, "me", {});
  check("the second member's off leaves the first member's on standing",
    meA3.focusOutline === true && meB3.focusOutline === false,
    JSON.stringify({ a: meA3.focusOutline, b: meB3.focusOutline }));
}

await main();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
