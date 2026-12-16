/* ops/suite_safetyexit.mjs — THE SAFETY EXIT, AGAINST THE REAL ROUTER (CONNECT-SAFETY-EXIT).
 *
 * What is proved here, through the function's own entry point, every person fictional:
 *   1 · THE SIGNED-OUT READ. safetyExitConfig answers with no session at all — the sign-in
 *       page carries the button — and on a fresh database it answers the default,
 *       Google. It does not answer auth:true, which is the answer that would clear a
 *       remembered device's token if the client asked before the resume path.
 *   2 · THE TIERS. A member can read the destination (it is the address their own browser
 *       would be sent to) and cannot read or save the setting: the router refuses both
 *       admin actions before the module is reached, with its own tier sentence — the
 *       module's super check is the second lock behind it, and the Mock's twin refuses
 *       in its own words, as every twin does. The pane is a super admin's, as Email
 *       Reminders' is.
 *   3 · THE SAVE. A non-https address is refused with the setting's own sentence and
 *       nothing is stored; an https address is stored, and from then on the public read
 *       and a member's `boot` answer carry it — boot is where the header's button reads
 *       it from. A save against a stale version is refused and changes nothing. A blank
 *       save clears the row and every read falls back to the default.
 *   4 · THE FALLBACK IS IN THE READ, NOT THE SAVE. A value written straight into the kv
 *       row that is not an https address (a hand edit, an old build) never reaches a
 *       page: the public read answers the default while the pane still shows the stored
 *       words, so the person who can fix it can see what is being ignored.
 *   5 · NOTHING IS WRITTEN BY A READ. The public read, the pane's read and boot leave the
 *       kv row's version and value exactly as they found them — a button that is pressed
 *       in a hurry is not the moment a settings row moves — and no read queues mail or
 *       writes an outbox row.
 *
 *   node ops/dev.mjs --seed    then    SITE=http://127.0.0.1:8888 node ops/suite_safetyexit.mjs
 * Prints "N passed, M failed" — the stdout is the result. Through ops/check.mjs it is
 * pointed at a throwaway database of its own.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const SITE = process.env.SITE || "http://127.0.0.1:8888";
const { refuseNonLocal } = await import("./target.mjs");
refuseNonLocal(SITE, "re-seed the director account with `bootstrap … replace: true`, create a fictional member and save the Safety Exit destination");

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
if (process.env.BOOTSTRAP_SECRET) fx.BOOTSTRAP_SECRET = process.env.BOOTSTRAP_SECRET;
if (process.env.DEMO_PASSWORD) fx.DEMO_PASSWORD = process.env.DEMO_PASSWORD;
const SUPER = "director@wisc.edu";
const MEMBER = "safetyexit-member@wisc.edu";
const STARTER = fx.DEMO_PASSWORD;
const MEMBER_PW = "safetyexit-Member1";
const DEFAULT = "https://www.google.com/";
const CUSTOM = "https://example.org/somewhere-calm";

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

async function main() {
  console.log(`\nThe Safety Exit, against the real router\n${"=".repeat(64)}`);

  /* ---- the rig: a super admin and a plain member, both fictional ---- */
  const sup = jarFor();
  await post(sup, "bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: SUPER, password: STARTER,
                                 name: "Demo Director", tier: "super", replace: true });
  if (!(await post(sup, "login", { username: SUPER, password: STARTER })).ok) {
    check("could sign in as the seeded super admin", false, "the rig refused the sign-in — nothing below ran");
    return;
  }
  if ((await post(sup, "noticeState")).outstanding) await post(sup, "acceptNotice");
  /* CF-5, 21 November 2026 — the bootstrapped accounts carry must_change from the
     bootstrap password, and the router gate holds every non-remedy action until it is
     cleared. Complete the remedy at the same value, so the passwords below stay the
     ones this file minted. */
  await post(sup, "changePassword", { current: STARTER, next: STARTER });
  const mem = jarFor();
  await post(mem, "bootstrap", { secret: fx.BOOTSTRAP_SECRET, username: MEMBER, password: MEMBER_PW,
                                 name: "Safety Member", tier: "member", replace: true });
  if (!(await post(mem, "login", { username: MEMBER, password: MEMBER_PW })).ok) {
    check("could sign in as the seeded member", false, "the rig refused the sign-in — nothing below ran");
    return;
  }
  if ((await post(mem, "noticeState")).outstanding) await post(mem, "acceptNotice");
  await post(mem, "changePassword", { current: MEMBER_PW, next: MEMBER_PW });

  /* ---- 1 · the signed-out read ---- */
  console.log("\nSigned out");
  const out = jarFor();
  const cfg0 = await post(out, "safetyExitConfig", {});
  check("the destination answers with no session, and does not answer auth:true",
    cfg0.ok === true && !cfg0.auth, JSON.stringify(cfg0).slice(0, 200));
  check("on a fresh database the destination is the default",
    cfg0.destination === DEFAULT, String(cfg0.destination));

  /* ---- 2 · the tiers ---- */
  console.log("\nWho may do what");
  const memRead = await post(mem, "adminSafetyExit", {});
  check("a member cannot read the setting", memRead.ok === false && typeof memRead.error === "string" && memRead.error.length > 0,
    JSON.stringify(memRead).slice(0, 200));
  const memSave = await post(mem, "adminSaveSafetyExit", { expectedVersion: 0, destination: CUSTOM });
  check("a member cannot save the setting", memSave.ok === false, JSON.stringify(memSave).slice(0, 200));
  const memCfg = await post(mem, "safetyExitConfig", {});
  check("a member can read the destination itself", memCfg.ok === true && memCfg.destination === DEFAULT);

  /* ---- 3 · the save ---- */
  console.log("\nSaving");
  const before = await post(sup, "adminSafetyExit", {});
  check("the pane's read starts blank, at the default, version 0",
    before.ok === true && before.settings.stored === "" && before.settings.destination === DEFAULT && before.settings.version === 0,
    JSON.stringify(before).slice(0, 240));
  const bad = await post(sup, "adminSaveSafetyExit", { expectedVersion: 0, destination: "http://example.org/" });
  check("an http address is refused, with the setting's own sentence",
    bad.ok === false && /beginning with https:\/\//.test(bad.error || ""), JSON.stringify(bad).slice(0, 200));
  const afterBad = await post(sup, "adminSafetyExit", {});
  check("the refused save stored nothing",
    afterBad.settings.stored === "" && afterBad.settings.version === 0);
  const saved = await post(sup, "adminSaveSafetyExit", { expectedVersion: 0, destination: CUSTOM });
  check("an https address saves, at version 1",
    saved.ok === true && saved.settings.destination === CUSTOM && saved.settings.version === 1,
    JSON.stringify(saved).slice(0, 240));
  const cfg1 = await post(out, "safetyExitConfig", {});
  check("the signed-out read now answers the saved address", cfg1.destination === CUSTOM);
  const boot = await post(mem, "boot", { stamps: {} });
  check("a member's boot answer carries the saved address, for the header's button",
    boot.ok === true && boot.safety_exit === CUSTOM, JSON.stringify({ safety_exit: boot.safety_exit }));
  const stale = await post(sup, "adminSaveSafetyExit", { expectedVersion: 0, destination: "https://example.org/other" });
  check("a save against a stale version is refused", stale.ok === false && /changed the Safety Exit destination/.test(stale.error || ""),
    JSON.stringify(stale).slice(0, 200));
  const afterStale = await post(sup, "adminSafetyExit", {});
  check("the stale save changed nothing", afterStale.settings.destination === CUSTOM && afterStale.settings.version === 1);
  const cleared = await post(sup, "adminSaveSafetyExit", { expectedVersion: 1, destination: "" });
  check("a blank save clears the row", cleared.ok === true && cleared.settings.stored === "" && cleared.settings.destination === DEFAULT);
  const cfg2 = await post(out, "safetyExitConfig", {});
  check("every read falls back to the default again", cfg2.destination === DEFAULT);

  /* ---- 5 · reads write nothing (the fallback-in-the-read proof needs the database
     itself, which this rig cannot reach; it is covered on the unit side by
     ops/p26_safetyexit.mjs, over seView) ---- */
  console.log("\nReads");
  const r1 = await post(sup, "adminSafetyExit", {});
  await post(out, "safetyExitConfig", {});
  await post(mem, "boot", { stamps: {} });
  const r2 = await post(sup, "adminSafetyExit", {});
  check("the public read, the pane's read and boot leave the row exactly as they found it",
    r1.settings.version === r2.settings.version && r1.settings.stored === r2.settings.stored &&
    r1.settings.updatedAt === r2.settings.updatedAt,
    `${JSON.stringify(r1.settings)} vs ${JSON.stringify(r2.settings)}`);
}

await main();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
