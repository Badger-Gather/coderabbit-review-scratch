/* The adminResetPassword row of the audit's permission matrix, re-driven — AND WIDENED.
 *
 * The audit's matrix (logs/matrix-0840.txt) drives every action against eight principals with a
 * fixed body, and its target for this action is `peerb@wisc.edu`, a MEMBER. That row therefore
 * says nothing at all about AUTH-001, which is about the TARGET's tier rather than the caller's:
 * it read `director OK · areadir OK · super OK` before this wave and reads the same after,
 * because resetting a member's password is the job the action exists for and still works.
 *
 * So this drives the same action against the same principals with THREE targets — a member, a
 * director and a super admin — which is the axis the matrix does not have. Run against the same
 * rig, printed in the same shape, so the two can be read side by side.
 *
 *   node docs/audit/2026-08-28/wave0/rig.mjs docs/audit/2026-08-28/wave0/matrix-reset.mjs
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

const SUPER = "mx-super@wisc.edu";
const boot = jarFetch();
await boot("bootstrap", { secret: SECRET, username: SUPER, password: SUPER_PW,
                          name: "Matrix Super", tier: "super", replace: true });
const root = await session(SUPER, SUPER_PW);
if (!root.ok) { console.log("could not sign in as the seeded super: " + JSON.stringify(root.why)); process.exit(1); }

/* Everyone else arrives by roster upload, as they do on the real site. */
const PEOPLE = [
  ["mx-member@wisc.edu", "Matrix Member", "member", "mx-pw-1", ""],
  ["mx-director@wisc.edu", "Matrix Director", "director", "mx-pw-2", ""],
  ["mx-areadir@wisc.edu", "Matrix AreaDir", "director", "mx-pw-3", "Programs"],
  ["mx-target-mem@wisc.edu", "Target Member", "member", "mx-pw-4", ""],
  ["mx-target-dir@wisc.edu", "Target Director", "director", "mx-pw-5", ""],
];
const csv = "Email,Name,Permission,Starting password,Directorate\n"
  + PEOPLE.map((p) => [p[0], p[1], p[2], p[3], p[4]].join(",")).join("\n") + "\n";
const applied = await root.call("adminImportPeople", { csv, apply: true, only: PEOPLE.map((p) => p[0]) });
if (!applied || applied.ok !== true) { console.log("roster apply failed: " + JSON.stringify(applied).slice(0, 300)); process.exit(1); }

const CALLERS = [
  ["signedout", null],
  ["member", ["mx-member@wisc.edu", "mx-pw-1"]],
  ["director", ["mx-director@wisc.edu", "mx-pw-2"]],
  ["areadir", ["mx-areadir@wisc.edu", "mx-pw-3"]],
  ["super", [SUPER, SUPER_PW]],
];
const TARGETS = [
  ["member", "mx-target-mem@wisc.edu"],
  ["director", "mx-target-dir@wisc.edu"],
  ["super", SUPER],
];

console.log(`# adminResetPassword — the target's tier, the axis logs/matrix-0840.txt does not have`);
console.log(`# ${SITE} — tier admin — re-driven ${process.env.WAVE0_STAMP || "28 August 2026"}`);
console.log(`# OK = a six-digit code came back · REF = refused, with the sentence · auth = not signed in`);
console.log("");
console.log("caller".padEnd(12) + TARGETS.map(([n]) => ("target:" + n).padEnd(26)).join(""));

const notes = [];
for (const [name, creds] of CALLERS) {
  const cells = [];
  for (const [, target] of TARGETS) {
    let out;
    if (!creds) { const c = jarFetch(); out = await c("adminResetPassword", { username: target }); }
    else {
      const s = await session(creds[0], creds[1]);
      if (!s.ok) { cells.push("signin-failed".padEnd(26)); continue; }
      out = await s.call("adminResetPassword", { username: target });
    }
    if (out && out.ok === true && /^\d{6}$/.test(String(out.starter || ""))) cells.push("OK".padEnd(26));
    else if (out && out.auth) cells.push("auth".padEnd(26));
    else {
      cells.push("REF".padEnd(26));
      notes.push(`${name} -> ${target}: ${String((out && out.error) || "").slice(0, 90)}`);
    }
  }
  console.log(name.padEnd(12) + cells.join(""));
}

console.log("");
console.log("# the refusals, in the words the caller is shown");
for (const n of [...new Set(notes)]) console.log("#   " + n);
console.log("# done.");
