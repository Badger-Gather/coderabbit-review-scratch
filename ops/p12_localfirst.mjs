/* Q21 — progress held on the device, and one boot request instead of seven.
 *
 * What this suite is for, in one line: the site now DELAYS writing training progress, and a
 * delay you cannot prove always ends is indistinguishable from losing somebody's compliance
 * record. So the assertions are about the contract the delay depends on, not about the saving.
 *
 * The assertion that would have caught this session's real defect is `a compliance section is
 * accepted`. The first draft of saveProgress refused any moduleId containing a colon, meaning
 * to block `req:` keys — and `compliance:<module>` is exactly how every training section is
 * addressed. Every gate was green; the site would simply have stopped recording training. It
 * was found by running the thing, and this is the guard that keeps it found.
 *
 * Run through ops/check.mjs, which points it at a throwaway local database.
 */

import fs from "node:fs";
import path from "node:path";
import url from "node:url";
/* DATA-002 + the floor, 4 September 2026 — A LINKS SAVE CARRIES THE LIST IT IS SHOWING.
   `adminSaveLinks` stores DIFFERENCES: a shipped row the save leaves out is a row the director
   took off the site. This probe used to send a registry of one row, which on the live site
   would have hidden the other seventy-five — silently, until finding 6 of the 4 September
   review; and since the floor went in it is refused by name and by count instead. So the probe
   sends what a director's pane sends: the shipped registry, plus its own row. */
import { shippedList as __shippedList } from "../netlify/lib/builtin-lists.mjs";
const probeRegistry = (row) => ({ entries: __shippedList("links").concat([row]) });

const HERE = path.dirname(url.fileURLToPath(import.meta.url));
const SITE = process.env.SITE || "http://127.0.0.1:8888";
/* SEE ops/target.mjs. THE DEFAULT IS LOOPBACK; THIS IS THE OTHER HALF — SITE set on purpose
   to something that is not this machine. There are no deploy previews on this project, so that
   is the members' site, and this suite writes to whatever it is pointed at. */
const { refuseNonLocal } = await import("./target.mjs");
refuseNonLocal(SITE, "save the link list over the one that is there — adminSaveLinks stores differences, so a shipped row this suite's probe registry leaves out is a row it hides");
const fx = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures", "demo-account.json"), "utf8"));
const PW = process.env.DEMO_PASSWORD || fx.DEMO_PASSWORD;
const PW2 = fx.DEMO_PASSWORD2 || PW;

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => {
  ok ? pass++ : fail++;
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok || !detail ? "" : `\n         ${detail}`}`);
};

console.log(`\nProgress held on the device, and one boot request — ${SITE}\n${"=".repeat(62)}`);

let cookie = "";
async function call(action, payload = {}, withCookie = true) {
  const r = await fetch(SITE + "/api", {
    method: "POST",
    headers: { "content-type": "application/json", ...(withCookie && cookie ? { cookie } : {}) },
    body: JSON.stringify({ action, ...payload }),
  });
  const set = r.headers.get("set-cookie");
  if (set && withCookie) cookie = set.split(";")[0];
  const out = await r.json();
  /* L2 · the post-sign-in sequence, walked the way a member walks it: ask what is outstanding,
     and agree only if something is. The router refuses every action outside PRE_ACCEPTANCE_OK
     (netlify/lib/notice.mjs) until this account has agreed to the CURRENT notice, so a rig that
     signs in and never agrees measures the gate rather than the thing it came to test.
     ONLY IF OUTSTANDING, and that is not tidiness: `acceptNotice` is a write and every write
     goes in the edit log, so agreeing on every sign-in would put a row in the log next to a
     `login` — which ops/p5_editlog.mjs correctly reads as "signing in wrote something".
     This weakens nothing. It is the same two tier-`user` actions the screen will call, over the
     same session; ops/_probe_accept.mjs is what proves the refusal still bites. */
  if (action === "login" && out && out.ok && cookie) {
    const notice = (a) => fetch(SITE + "/api", {
      method: "POST", headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({ action: a }),
    }).then((x) => x.json());
    if ((await notice("noticeState")).outstanding) await notice("acceptNotice");
  }
  return out;
}

/* ---- signed OUT: the new actions are not public ---- */
const outBoot = await call("boot", {}, false);
check("boot refuses somebody with no session", outBoot.ok === false && outBoot.auth === true,
  JSON.stringify(outBoot).slice(0, 160));
const outSave = await call("saveProgress", { items: [{ moduleId: "compliance", itemId: "x", done: true }] }, false);
check("saveProgress refuses somebody with no session", outSave.ok === false && outSave.auth === true,
  JSON.stringify(outSave).slice(0, 160));

/* ---- sign in (the seeded director is must-change) ---- */
await call("login", { username: "director@wisc.edu", password: PW, geo: { country: "US" } });
await call("changePassword", { current: PW, next: PW2 });
const li = await call("login", { username: "director@wisc.edu", password: PW2, geo: { country: "US" } });
if (!li.ok) {
  console.log(` FAIL  could not sign in: ${li.error || "no reason given"}`);
  console.log(`\n  ${pass} passed, ${fail + 1} failed\n`);
  process.exit(0);
}

/* ---- boot carries what the seven calls carried ---- */
const b1 = await call("boot", {});
check("boot answers with a session", b1.ok === true, JSON.stringify(b1).slice(0, 200));
check("boot carries the roster the contact tokens need", Array.isArray(b1.people),
  `people was ${typeof b1.people}`);
check("boot carries the field registry", Array.isArray(b1.fields) && b1.fields.length > 0,
  `fields length ${b1.fields && b1.fields.length}`);
check("boot carries the template file the roster upload offers", typeof b1.templateCsv === "string" && b1.templateCsv.length > 0);
check("boot carries this year and this person's progress",
  typeof b1.year === "number" && Array.isArray(b1.items));
check("boot carries a stamp for all four editable datasets",
  b1.stamps && ["linkRegistry", "resources", "quiz", "contacts"].every((k) => k in b1.stamps),
  JSON.stringify(b1.stamps));

/* Compare against what the individual actions still answer. They remain the one implementation
   — boot calls them — so this is really asserting that the composition did not drop a field. */
const [me, dir, reg] = [await call("me"), await call("directory"), await call("fieldRegistry")];
check("boot's progress matches what `me` answers", JSON.stringify(b1.items) === JSON.stringify(me.items));
check("boot's roster matches what `directory` answers", JSON.stringify(b1.people) === JSON.stringify(dir.people));
check("boot's fields match what `fieldRegistry` answers", JSON.stringify(b1.fields) === JSON.stringify(reg.fields));

/* ---- the conditional part ---- */
const b2 = await call("boot", { stamps: b1.stamps });
check("nothing changed means nothing is re-sent", Object.keys(b2.changed || {}).length === 0,
  `re-sent ${Object.keys(b2.changed || {}).join(", ")}`);
check("a client holding no stamps at all is sent everything",
  Object.keys((await call("boot", {})).changed || {}).length === 4);

/* THE ONE THAT MATTERS FOR CORRECTNESS, not for cost. A director edits the link registry; the
   next boot must send the new copy. A cache keyed on "have we loaded this" instead of on the
   stamp would serve the old one, and the director would conclude the save did not work — rule
   16, already paid for once on this project. */
const saved = await call("adminSaveLinks", { registry: probeRegistry({ id: "l1", label: "Probe link", url: "https://example.org" }) });
if (saved.ok) {
  const b3 = await call("boot", { stamps: b1.stamps });
  check("an edited dataset comes back with a new stamp", b3.stamps.linkRegistry !== b1.stamps.linkRegistry,
    `${b1.stamps.linkRegistry} -> ${b3.stamps.linkRegistry}`);
  check("an edited dataset is re-sent to a client holding the old stamp", !!(b3.changed && b3.changed.linkRegistry));
  const b4 = await call("boot", { stamps: b3.stamps });
  check("and is not re-sent once the client has it", !(b4.changed && b4.changed.linkRegistry));
} else {
  check("an edited dataset comes back with a new stamp", false, `could not save links: ${saved.error}`);
}

/* ---- the batch write ---- */
const batch = await call("saveProgress", {
  items: [
    { moduleId: "compliance", itemId: "p-a", done: true },
    { moduleId: "compliance", itemId: "p-b", done: true },
  ],
});
check("a batch writes every item it was given", batch.ok && batch.written === 2, JSON.stringify(batch).slice(0, 160));
check("a batch answers with the progress that resulted",
  Array.isArray(batch.items) && batch.items.includes("compliance:p-a") && batch.items.includes("compliance:p-b"));

/* THE REGRESSION GUARD FOR THIS SESSION'S DEFECT. */
const sec = await call("saveProgress", { items: [{ moduleId: "compliance:privacy", itemId: "s3", done: true }] });
check("a compliance section is accepted, colon and all",
  sec.ok && sec.written === 1 && sec.refused === 0 && sec.items.includes("compliance:privacy:s3"),
  JSON.stringify(sec).slice(0, 200));

/* A requirement key may not travel this way — completeRequirement carries the walked-the-module
   guard and this endpoint must not be a way round it. And the refusal is COUNTED. */
const bad = await call("saveProgress", {
  items: [{ moduleId: "req", itemId: "compliance", done: true }, { moduleId: "compliance", itemId: "p-c", done: true }],
});
check("a requirement key is refused", bad.ok && bad.refused === 1 && bad.written === 1, JSON.stringify(bad).slice(0, 160));
check("the refusal does not stop the rest of the batch", bad.items.includes("compliance:p-c"));
check("and the requirement was really not written", !bad.items.some((k) => k.indexOf("req:") === 0),
  bad.items.filter((k) => k.indexOf("req:") === 0).join(", "));

/* Order inside one batch. Somebody who ticks a box and unticks it before leaving the page must
   end unticked — Postgres refuses to update the same row twice in one statement, so this is
   also the assertion that the collapse happens before the write rather than throwing. */
const order = await call("saveProgress", {
  items: [
    { moduleId: "compliance", itemId: "p-d", done: true },
    { moduleId: "compliance", itemId: "p-d", done: false },
  ],
});
check("tick then untick in one batch ends unticked",
  order.ok && !order.items.includes("compliance:p-d"), JSON.stringify(order).slice(0, 160));

const empty = await call("saveProgress", { items: [] });
check("an empty batch is not an error", empty.ok === true && empty.written === 0);

const huge = await call("saveProgress", {
  items: Array.from({ length: 501 }, (_, i) => ({ moduleId: "compliance", itemId: `big-${i}`, done: true })),
});
check("a runaway batch is refused rather than written", huge.ok === false, JSON.stringify(huge).slice(0, 120));

/* ---- the session ---- */
const { SESSION_HOURS, LAST_SEEN_STALE_MIN } = await import("../netlify/lib/auth.mjs");
check("a session lasts the twelve hours Nicholas asked for", SESSION_HOURS === 12, `it is ${SESSION_HOURS}`);
check("the liveness stamp has a staleness window rather than writing every request",
  Number.isFinite(LAST_SEEN_STALE_MIN) && LAST_SEEN_STALE_MIN > 0, `it is ${LAST_SEEN_STALE_MIN}`);

console.log(`\n  ${pass} passed, ${fail} failed\n`);
