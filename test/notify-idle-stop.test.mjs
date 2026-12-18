/* Q-1293 (14 December 2026): the portal's minute ask (notify.summary, portal/shell.js › startCounts) idle-stops
 * on the Q-1274 pattern — the same pattern the status page poll (status.js) and the intake watch (home.js) carry.
 * A sign of anyone is a press, a key, a scroll or a touch; pointer movement alone is not a sign, and counting it
 * kept the ask alive for as long as the pointer moved, so a tab watched only as a dashboard never let the
 * database sleep. The ask itself is unchanged: same action, same minute, same reply — it simply is not made
 * once the tab has been untouched for IDLE_MS, and the first sign after that asks at once. This file reads the
 * three polls' sources and holds the contract; the browser suites hold what the polls draw. */

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = (rel) => fs.readFileSync(new URL(rel, import.meta.url), "utf8");
const shell = read("../site/assets/js/portal/shell.js");
const status = read("../site/assets/js/status.js");
const home = read("../site/assets/js/home.js");

/* The presence listeners a poll wires in its idle-stop block: the quoted event names in the
 * addEventListener list that feeds the poll's last-activity stamp. */
function presenceTypes(src, marker) {
  const at = src.indexOf(marker);
  assert.ok(at >= 0, `idle-stop block found (${marker})`);
  const block = src.slice(at, at + 2600);
  const types = new Set();
  for (const m of block.matchAll(/\[((?:"[a-z]+",?\s*)+)\]/g))
    for (const q of m[1].matchAll(/"([a-z]+)"/g)) types.add(q[1]);
  types.delete("visibilitychange");
  return types;
}

test("the minute ask carries the idle gate: visible, and untouched for less than IDLE_MS", () => {
  assert.match(shell, /setInterval\(tick, 60000\)/, "the ask still ticks every minute");
  assert.match(shell, /document\.visibilityState === "visible" && Date\.now\(\) - activity\.seen < IDLE_MS\) refreshCounts\(ctx\)/,
    "the tick asks only while the tab is in view and recently touched — an idle or hidden tab makes no ask, so no database statement runs for it");
  assert.match(shell, /call\("notify\.summary", \{\}, \{ persistent: true \}\)/, "the ask itself is unchanged");
});

test("pointer movement alone is not a sign of anyone in the portal shell", () => {
  assert.ok(!/addEventListener\("pointermove"/.test(shell),
    "no pointermove listener feeds the shell's activity stamp (Q-1293)");
});

test("the portal's presence set is the Q-1274 set, matching the status poll exactly", () => {
  const portal = presenceTypes(shell, "function startCounts");
  const statusTypes = presenceTypes(status, "async function start()");
  assert.deepEqual([...portal].sort(), ["keydown", "pointerdown", "touchstart", "wheel"],
    "the portal counts a press, a key, a scroll or a touch — nothing else");
  assert.deepEqual([...portal].sort(), [...statusTypes].sort(),
    "the portal and the status page count the same signs of anyone");
  const intake = presenceTypes(home, "function watchIntake");
  for (const t of intake) assert.ok(portal.has(t), `the intake watch's sign ${t} is also a portal sign`);
});

test("coming back asks at once: the first sign after IDLE_MS, and the tab's return", () => {
  assert.match(shell, /if \(away && ctx\.me && document\.visibilityState === "visible"\) refreshCounts\(ctx\)/,
    "the first press, key, scroll or touch after the idle span asks at once");
  assert.match(shell, /addEventListener\("visibilitychange", \(\) => \{ if \(document\.visibilityState === "visible" && ctx\.me\) \{ activity\.seen = Date\.now\(\); refreshCounts\(ctx\); \} \}\)/,
    "returning to the tab asks at once, as before");
});
