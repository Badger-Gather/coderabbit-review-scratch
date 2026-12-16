/* verify-probe.mjs — minimal reachability + super sign-in check against the LOCAL rig. */
const SITE = process.env.SITE || "http://127.0.0.1:8888";
function jar() {
  let c = "";
  return { get: () => c, async call(action, payload = {}) {
    const r = await fetch(`${SITE}/api`, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8", ...(c ? { cookie: c } : {}) }, body: JSON.stringify({ action, ...payload }) });
    const sc = r.headers.get("set-cookie") || ""; const m = /bsi_sess=([^;]*)/.exec(sc); if (m) c = `bsi_sess=${m[1]}`;
    let b; try { b = await r.json(); } catch { b = { ok: false, error: "<non-json>" }; }
    return { status: r.status, ...b };
  } };
}
const su = jar();
const r = await su.call("login", { username: "director@wisc.edu", password: "local-demo-1", geo: { country: "US" } });
console.log("login status", r.status, "ok", r.ok, "tier", r.tier || (r.me && r.me.tier));
const spill = await su.call("spillDesk", {});
console.log("spillDesk ->", JSON.stringify(spill).slice(0, 160));
