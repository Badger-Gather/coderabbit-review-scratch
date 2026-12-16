/* The adminImportPeople row of the audit's permission matrix, re-driven — AND WIDENED, exactly
 * as matrix-reset.mjs widens adminResetPassword's.
 *
 * The audit's matrix (logs/matrix-0840.txt line 61) drives every action against eight principals
 * with a minimal body, and for this action that body carries no Starting password column at all:
 *   adminImportPeople  admin  auth  REF:dir  REF:dir  REF:dir  ref  ref  ref  auth
 * That row says nothing about AUTH-001's second door, which is about the tier of the account
 * each ROW NAMES rather than the tier of the caller — and it reads the same before and after
 * this fix, because a director may still upload a roster and that is the job.
 *
 * So this drives the same action, with a two-column file whose only content is a Starting
 * password, against three target tiers: a member, a fellow director, and a super admin. Printed
 * in the same shape as matrix-reset.mjs so the two read side by side.
 *
 *   node docs/audit/2026-08-28/wave0/rig.mjs docs/audit/2026-08-28/wave0/matrix-import.mjs
 */

const SITE = process.env.SITE || "http://127.0.0.1:8888";
const SECRET = process.env.BOOTSTRAP_SECRET || "local-build-key";
const SUPER_PW = process.env.DEMO_PASSWORD || "local-demo-1";

function jarFetch() {
  let jar = "";
  return async function call(action, body = {}) {
    const r = await fetch(`${SITE}/api`, { method: "POST",
      headers: { "content-type": "application/json", ...(jar ? { cookie: jar } : {}) },
      body: JSON.stringify({ action, ...body }) });
    const set = r.headers.get("set-cookie");
    if (set) jar = set.split(";")[0];
    return r.json();
  };
}
async function session(username, password) {
  const call = jarFetch();
  const out = await call("login", { username, password });
  if (out && out.ok && (await call("noticeState")).outstanding) await call("acceptNotice");
  return { call, ok: !!(out && out.ok), why: out && out.error };
}

const SUPER = "mi-super@wisc.edu";
const boot = jarFetch();
await boot("bootstrap", { secret: SECRET, username: SUPER, password: SUPER_PW,
                          name: "Matrix Super", tier: "super", replace: true });
const root = await session(SUPER, SUPER_PW);
if (!root.ok) { console.log("could not sign in as the seeded super: " + JSON.stringify(root.why)); process.exit(1); }

const PEOPLE = [
  ["mi-member@wisc.edu", "Matrix Member", "member", "mi-pw-1", ""],
  ["mi-director@wisc.edu", "Matrix Director", "director", "mi-pw-2", ""],
  ["mi-areadir@wisc.edu", "Matrix AreaDir", "director", "mi-pw-3", "Programs"],
  ["mi-target-mem@wisc.edu", "Target Member", "member", "mi-pw-4", ""],
  ["mi-target-dir@wisc.edu", "Target Director", "director", "mi-pw-5", ""],
];
const csv = "Email,Name,Permission,Starting password,Directorate\n"
  + PEOPLE.map((p) => p.join(",")).join("\n") + "\n";
const applied = await root.call("adminImportPeople", { csv, apply: true, only: PEOPLE.map((p) => p[0]) });
if (!applied || applied.ok !== true) { console.log("roster apply failed: " + JSON.stringify(applied).slice(0, 300)); process.exit(1); }

const CALLERS = [
  ["signedout", null],
  ["member", ["mi-member@wisc.edu", "mi-pw-1"]],
  ["director", ["mi-director@wisc.edu", "mi-pw-2"]],
  ["areadir", ["mi-areadir@wisc.edu", "mi-pw-3"]],
  ["super", [SUPER, SUPER_PW]],
];
const TARGETS = [
  ["member", "mi-target-mem@wisc.edu"],
  ["director", "mi-target-dir@wisc.edu"],
  ["super", SUPER],
];

/* The planted password differs per caller and target so that a sign-in below can only succeed
   on the credential this exact request wrote. */
const planted = (caller, target) => `mi-${caller}-${target.split("@")[0]}-11`;

console.log("# adminImportPeople, Starting password column — the target's tier, the axis");
console.log("# logs/matrix-0840.txt does not have for this action either");
console.log(`# ${SITE} — tier admin — re-driven ${process.env.WAVE0_STAMP || "29 August 2026"}`);
console.log("# SET = the uploaded password signs that account in afterwards");
console.log("# LEFT = the row applied, the column was refused and the reply named the row");
console.log("# auth = not signed in · ref = the whole action refused");
console.log("");
console.log("caller".padEnd(12) + TARGETS.map(([n]) => ("target:" + n).padEnd(26)).join(""));

const notes = [];
for (const [name, creds] of CALLERS) {
  const cells = [];
  for (const [tname, target] of TARGETS) {
    const pw = planted(name, target);
    const file = `Email,Starting password\n${target},${pw}\n`;
    let out, call;
    if (!creds) { call = jarFetch(); out = await call("adminImportPeople", { csv: file, apply: true, only: [target] }); }
    else {
      const s = await session(creds[0], creds[1]);
      if (!s.ok) { cells.push("signin-failed".padEnd(26)); continue; }
      out = await s.call("adminImportPeople", { csv: file, apply: true, only: [target] });
    }
    if (out && out.auth) { cells.push("auth".padEnd(26)); continue; }
    if (!out || out.ok !== true) {
      cells.push("ref".padEnd(26));
      notes.push(`${name} -> ${tname}: ${String((out && out.error) || "").slice(0, 90)}`);
      continue;
    }
    /* DID IT LAND? Asked of the sign-in door rather than of the reply, because the reply said
       `{ok:true, imported:1}` in every one of these cells before the fix — including the ones
       where the column had supposedly been ignored. */
    const probe = await session(target, pw);
    cells.push((probe.ok ? "SET" : "LEFT").padEnd(26));
    if (!probe.ok) {
      const said = ((out.problems || []).find((p) => /Starting password/.test(p)) || "(no problem line)");
      notes.push(`${name} -> ${tname}: ${said.slice(0, 110)}`);
    }
  }
  console.log(name.padEnd(12) + cells.join(""));
}

console.log("");
console.log("# what the uploader is told, in the words the reply carries");
for (const n of [...new Set(notes)]) console.log("#   " + n);
console.log("# done.");
