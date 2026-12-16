/* Round-trip + behaviour probe for the Policy Index, against the rig. */
const SITE = "http://127.0.0.1:8888";
let cookie = "";
async function call(action, body = {}) {
  const res = await fetch(`${SITE}/api`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify({ action, ...body }),
  });
  const sc = res.headers.get("set-cookie");
  if (sc) cookie = sc.split(";")[0];
  return res.json();
}
let pass = 0, fail = 0;
function check(name, cond, extra = "") {
  if (cond) { pass++; console.log("  ok  ", name); }
  else { fail++; console.log("  FAIL", name, extra); }
}
await call("login", { username: "director@wisc.edu", password: "local-demo-1" });
await call("acceptNotice", {});

const exp = await call("policyExport", {});
check("export carries all 90 rows", exp.ok && exp.rows.length === 90, JSON.stringify(exp).slice(0, 120));
const H = exp.cols;
const ix = (n) => H.indexOf(n);
const rows = exp.rows.map((r) => r.slice());

/* edit three rows, retire one, add one, delete one */
const byId = (id) => rows.find((r) => String(r[ix("id")]) === String(id));
const r1 = byId(1), r2 = byId(2), r3 = byId(3);
r1[ix("owner")] = "Board Chair (probe)";
r2[ix("keywords")] = (r2[ix("keywords")] || "") + ", probe-word";
const retired = byId(4);
retired[ix("status")] = "Retired"; retired[ix("superseded_by")] = "Board Policy IV";
const gone = byId(5);
rows.splice(rows.indexOf(gone), 1);
const added = H.map(() => "");
added[ix("title")] = "Probe Policy — Temporary"; added[ix("citation")] = "Probe-1"; added[ix("scope")] = "external";
added[ix("authority")] = "UW–Madison"; added[ix("category")] = "Privacy & Records"; added[ix("owner")] = "Executive Board";
added[ix("status")] = "Active"; added[ix("summary")] = "A probe row."; added[ix("source_url")] = "https://example.org/probe";
added[ix("applies_to")] = "All members";
rows.push(added);

const pv = await call("policyBulkPreview", { header: H, rows, downloadedAt: exp.downloadedAt });
check("preview: 1 create", pv.plan.creates.length === 1, JSON.stringify(pv.plan.creates).slice(0, 100));
check("preview: 3 updates (2 edits + 1 retire)", pv.plan.updates.length === 3, "got " + pv.plan.updates.length);
check("preview: deleted row causes no change", pv.plan.updates.every((u) => u.id !== 5) && pv.plan.creates.every((c) => c.value.title !== gone[ix("title")]));
check("preview: 0 errors", pv.plan.errors.length === 0, JSON.stringify(pv.plan.errors).slice(0, 200));
check("preview: 86 unchanged", pv.plan.unchanged === 86, "got " + pv.plan.unchanged);
const ap = await call("policyBulkApply", { plan: pv.plan });
check("apply ok", ap.ok && ap.applied.created === 1 && ap.applied.updated === 3, JSON.stringify(ap).slice(0, 150));
const after = await call("policyAdminList", {});
check("register now 91", after.entries.length === 91);
check("retired row kept as Retired", after.entries.find((e) => e.id === 4).status === "Retired");
check("deleted-row entry untouched", after.entries.find((e) => e.id === 5).status !== "Retired");

/* a mistyped status is a named row error and applies nothing */
const bad = exp.rows.map((r) => r.slice());
bad[10][ix("status")] = "Actve";
const pvBad = await call("policyBulkPreview", { header: H, rows: bad, downloadedAt: exp.downloadedAt });
check("mistyped status: 1 error naming row 12", pvBad.plan.errors.length === 1 && pvBad.plan.errors[0].row === 12 && /status/.test(pvBad.plan.errors[0].problems.join(" ")), JSON.stringify(pvBad.plan.errors).slice(0, 200));

/* member reads: list hides retired + body; get returns the verbatim text */
const list = await call("policyList", {});
check("member list excludes Retired", list.entries.every((e) => e.status !== "Retired"));
check("member list carries no body", list.entries.every((e) => e.body === undefined));
const own = after.entries.find((e) => e.citation === "Board Policy XVII");
const got = await call("policyGet", { id: own.id });
check("policyGet returns verbatim body", got.ok && got.entry.body.length > 500 && got.entry.body.includes("General Principle"), (got.entry.body || "").slice(0, 80));
check("policyGet strips admin notes", got.entry.notes === undefined);

/* sync settings round-trip (key never returned) */
const ss = await call("policySyncSettings", { url: "https://script.google.com/macros/s/PROBE/exec", key: "probe-key" });
check("sync settings saved, key withheld", ss.ok && ss.hasKey === true && !JSON.stringify(ss).includes("probe-key"));

/* the Doc is the master (his ruling, 15 November 2026): a mapped policy's text
   cannot be edited in Connect, its metadata still can, and text arrives from
   the Doc through the poller's action, leaving its revision in history */
const edited = await call("policySave", { entry: { ...got.entry, body: got.entry.body + "\nA probe sentence added by the probe." } });
check("edit of a mapped policy's text is refused (the Doc is the master)", !edited.ok && /Google Doc/.test(edited.error || ""), JSON.stringify(edited).slice(0, 150));
const metaEdit = await call("policySave", { entry: { ...got.entry, owner: "Probe Owner" } });
check("a metadata edit on the same policy still saves", metaEdit.ok && metaEdit.entry.owner === "Probe Owner", JSON.stringify(metaEdit).slice(0, 150));
const arrival = await call("policySyncFromDoc", { key: "probe-key", tab: got.entry.doc_tab, anchor: got.entry.doc_anchor, text: got.entry.body + "\nA probe sentence added by the Doc." });
check("a Doc arrival applies", arrival.ok && arrival.applied === true, JSON.stringify(arrival).slice(0, 150));
const hist = await call("policyHistory", { id: own.id });
check("history shows the text change with before/after", hist.ok && hist.items.some((i) => i.kind === "text" && i.who === "Google Doc" && i.after.includes("probe sentence") && !i.before.includes("probe sentence")), JSON.stringify(hist.items).slice(0, 200));
check("history shows the bulk change too", hist.items.some((i) => i.kind === "change"));

/* external entries cannot take text */
const ext = after.entries.find((e) => e.scope === "external");
const extSave = await call("policySave", { entry: { ...ext, body: "should not stick" } });
const extAfter = await call("policyGet", { id: ext.id });
check("external body forced empty", extSave.ok && extAfter.entry.body === "");

/* the Connect → Doc send action was retired with the direction reversal */
const run = await call("policySyncRun", {});
check("sync run action is retired", !run.ok && run.error === "Unknown action.", JSON.stringify(run).slice(0, 150));

console.log(`\nPROBE: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
