/* The adminSavePerson and spillDesk rows of the audit's permission matrix, re-driven — AND
 * WIDENED, the same way matrix-reset.mjs and matrix-import.mjs widen theirs.
 *
 * The audit's matrix (logs/matrix-0840.txt) drives every action against eight principals with a
 * minimal body. For `adminSavePerson` that body carries no `fields` at all, so the row says
 * nothing about WHICH fields a caller may write, and it reads the same before and after this
 * fix — a director may still save a person, which is the job. For `spillDesk` the row says who
 * may call it, not who can arrange to be allowed.
 *
 * So this drives the axis the matrix does not have: each caller tries to set `spillRole` on a
 * target, and then the target is asked whether the desk opens for them.
 *
 *   node docs/audit/2026-08-28/wave0/rig.mjs docs/audit/2026-08-28/wave0/matrix-spill.mjs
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

const SUPER = "ms-super@wisc.edu";
const boot = jarFetch();
await boot("bootstrap", { secret: SECRET, username: SUPER, password: SUPER_PW,
                          name: "Matrix Super", tier: "super", replace: true });
const root = await session(SUPER, SUPER_PW);
if (!root.ok) { console.log("could not sign in as the seeded super: " + JSON.stringify(root.why)); process.exit(1); }

const PEOPLE = [
  ["ms-member@wisc.edu", "Matrix Member", "member", "ms-pw-1"],
  ["ms-director@wisc.edu", "Matrix Director", "director", "ms-pw-2"],
  ["ms-areadir@wisc.edu", "Matrix AreaDir", "director", "ms-pw-3"],
  ["ms-target@wisc.edu", "Matrix Target", "member", "ms-pw-4"],
];
const csv = "Email,Name,Permission,Starting password\n"
  + PEOPLE.map((p) => p.join(",")).join("\n") + "\n";
const applied = await root.call("adminImportPeople", { csv, apply: true, only: PEOPLE.map((p) => p[0]) });
if (!applied || applied.ok !== true) { console.log("roster apply failed: " + JSON.stringify(applied).slice(0, 300)); process.exit(1); }

const CALLERS = [
  ["signedout", null],
  ["member", ["ms-member@wisc.edu", "ms-pw-1"]],
  ["director", ["ms-director@wisc.edu", "ms-pw-2"]],
  ["areadir", ["ms-areadir@wisc.edu", "ms-pw-3"]],
  ["super", [SUPER, SUPER_PW]],
];

console.log("# adminSavePerson, the SPILL role column — the axis logs/matrix-0840.txt does not have");
console.log(`# ${SITE} — tier admin — re-driven ${process.env.WAVE0_STAMP || "29 August 2026"}`);
console.log("# SET   = the value the caller sent is stored afterwards");
console.log("# LEFT  = the save applied, the field was not moved, and the reply named it");
console.log("# ref / auth = the whole action was refused / not signed in");
console.log("");
console.log("caller".padEnd(12) + "on somebody else".padEnd(22) + "on themselves".padEnd(22) + "desk opens for them");

async function trySet(s, target, value) {
  const out = await s.call("adminSavePerson", { username: target, fields: { spillRole: value } });
  if (!out || out.auth) return { cell: "auth", out };
  if (out.ok !== true) return { cell: "ref", out };
  const back = await root.call("adminPerson", { username: target });
  const got = (((back || {}).person || {}).profile || {}).spillRole || "";
  return { cell: got === value ? "SET" : "LEFT", out };
}

const notes = [];
for (const [name, creds] of CALLERS) {
  /* Reset the target's stored role between callers, so each cell measures its own request. */
  await root.call("adminSavePerson", { username: "ms-target@wisc.edu", fields: { spillRole: "" } });

  let onOther = "auth", onSelf = "auth", desk = "auth";
  if (!creds) {
    const c = jarFetch();
    const o = await c("adminSavePerson", { username: "ms-target@wisc.edu", fields: { spillRole: "Response Coordinator" } });
    onOther = o && o.auth ? "auth" : (o && o.ok ? "SET" : "ref");
    const d = await c("spillDesk", {});
    desk = d && d.auth ? "auth" : (d && d.ok ? "OPENS" : "refused");
    onSelf = "—";
  } else {
    const s = await session(creds[0], creds[1]);
    if (!s.ok) { console.log(name.padEnd(12) + "signin-failed"); continue; }
    const a = await trySet(s, "ms-target@wisc.edu", "Response Coordinator");
    onOther = a.cell;
    if (a.cell === "LEFT") notes.push(`${name} -> somebody else: ${JSON.stringify((a.out || {}).ignored || [])}`);
    if (a.cell === "ref") notes.push(`${name} -> somebody else: ${String((a.out || {}).error || "").slice(0, 80)}`);

    const b = await trySet(s, creds[0], "Response Coordinator");
    onSelf = b.cell;

    const d = await s.call("spillDesk", {});
    desk = d && d.auth ? "auth" : (d && d.ok === true ? "OPENS" : "refused");
    if (desk === "refused") notes.push(`${name} -> the desk: ${String((d || {}).error || "").slice(0, 80)}`);
  }
  console.log(name.padEnd(12) + onOther.padEnd(22) + onSelf.padEnd(22) + desk);
}

console.log("");
console.log("# what the caller is told");
for (const n of [...new Set(notes)]) console.log("#   " + n);
console.log("# done.");
