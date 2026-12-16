/* The centre console page (Connect multi-organisation Phase 5). One page,
 * the console's own actions, nothing third-party. Consequential acts run
 * the step-up: the page asks the console for a verification challenge bound
 * to the act and its parameters, runs the admin's authenticator, and sends
 * the act with the assertion riding on it. */
"use strict";

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function api(action, body = {}) {
  const res = await fetch("/api", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, ...body }) });
  const data = await res.json().catch(() => ({ ok: false, error: "The console did not answer." }));
  return data;
}
function show(id) { for (const v of ["viewSignin", "viewPassword", "viewMain"]) $(v).hidden = v !== id; }

/* ---- WebAuthn helpers (the browser's own conversions) ---- */
const b64uToBuf = (s) => Uint8Array.from(atob(String(s).replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(String(s).length / 4) * 4, "=")), (c) => c.charCodeAt(0)).buffer;
const bufToB64u = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
function credToJson(cred) {
  const r = cred.response;
  const out = { id: cred.id, rawId: bufToB64u(cred.rawId), type: cred.type, response: {} };
  if (r.attestationObject) out.response.attestationObject = bufToB64u(r.attestationObject);
  if (r.clientDataJSON) out.response.clientDataJSON = bufToB64u(r.clientDataJSON);
  if (r.authenticatorData) out.response.authenticatorData = bufToB64u(r.authenticatorData);
  if (r.signature) out.response.signature = bufToB64u(r.signature);
  if (r.userHandle) out.response.userHandle = bufToB64u(r.userHandle);
  if (typeof r.getTransports === "function") out.response.transports = r.getTransports();
  return out;
}

/* The step-up for one act: challenge, ceremony, then the act itself with
 * the assertion. An admin with no passkey is told to enrol one. */
async function verifiedAct(act, params, send) {
  const opts = await api("centre.verify.options", { act, params });
  if (!opts.ok) { $("mainMsg").textContent = opts.error || "That act could not be verified."; return null; }
  const pk = opts.publicKey;
  let assertion;
  try {
    const cred = await navigator.credentials.get({ publicKey: {
      challenge: b64uToBuf(pk.challenge), rpId: pk.rpId, timeout: pk.timeout,
      userVerification: pk.userVerification,
      allowCredentials: (pk.allowCredentials || []).map((c) => ({ type: "public-key", id: b64uToBuf(c.id), transports: c.transports || [] })),
    } });
    assertion = credToJson(cred);
  } catch { $("mainMsg").textContent = "The passkey proof was cancelled."; return null; }
  const out = await send({ ...params, assertion });
  if (!out.ok) $("mainMsg").textContent = out.error || "The console refused that.";
  return out;
}

/* ---- sign-in ---- */
$("signinForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const out = await api("centre.signin", { email: $("signinEmail").value, password: $("signinPassword").value });
  if (!out.ok) { $("signinMsg").textContent = out.error; return; }
  await enter(out.admin);
});
$("passkeySignin").addEventListener("click", async () => {
  const email = $("signinEmail").value;
  const opts = await api("centre.passkey.signinOptions", { email });
  if (!opts.ok) { $("signinMsg").textContent = opts.error; return; }
  const pk = opts.publicKey;
  try {
    const cred = await navigator.credentials.get({ publicKey: {
      challenge: b64uToBuf(pk.challenge), rpId: pk.rpId, timeout: pk.timeout, userVerification: pk.userVerification,
      allowCredentials: (pk.allowCredentials || []).map((c) => ({ type: "public-key", id: b64uToBuf(c.id), transports: c.transports || [] })),
    } });
    const out = await api("centre.passkey.signinFinish", { credential: credToJson(cred) });
    if (!out.ok) { $("signinMsg").textContent = out.error; return; }
    await enter(out.admin);
  } catch { $("signinMsg").textContent = "The passkey sign-in was cancelled."; }
});
$("passwordForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const out = await api("centre.password", { current: $("pwCurrent").value, next: $("pwNext").value });
  if (!out.ok) { $("passwordMsg").textContent = out.error; return; }
  show("viewSignin");
  $("signinMsg").textContent = "Password set. Sign in with it.";
});
$("signOut").addEventListener("click", async () => { await api("centre.signout", {}); location.reload(); });

async function enter(admin) {
  $("who").textContent = admin ? `${admin.name} <${admin.email}>` : "";
  $("signOut").hidden = false;
  if (admin && admin.mustChange) { show("viewPassword"); return; }
  show("viewMain");
  await loadInstances(); await loadPasskeys(); await loadAdmins(); await loadAudit();
}

/* ---- tabs ---- */
for (const b of document.querySelectorAll(".tabs button")) b.addEventListener("click", () => {
  for (const x of document.querySelectorAll(".tabs button")) x.classList.toggle("on", x === b);
  for (const t of ["instances", "passkeys", "admins", "audit"]) $(`tab-${t}`).hidden = t !== b.dataset.tab;
});

/* ---- instances ---- */
$("regBtn").addEventListener("click", async () => {
  let config = null;
  try { config = JSON.parse($("regConfig").value); } catch { $("mainMsg").textContent = "That is not JSON."; return; }
  /* Registration is a verified act: the assertion binds the instance the
   * config names, its address and its kind — and, since fix round 2, the
   * canonical hash of the full field set that will be registered, computed
   * here over the same values in the same order the console computes it
   * (centre/lib/registry.mjs, registeredFieldsHash). */
  const instanceId = config && config.org ? String(config.org.id || "") : "";
  const baseUrl = $("regBaseUrl").value;
  const kind = "local";
  const canonical = {
    id: instanceId,
    name: config && config.org ? String(config.org.name || "") : "",
    programName: config && config.org ? String(config.org.programName || "") : "",
    domain: config && config.web ? String(config.web.memberDomain || "") : "",
    timezone: config && config.year ? String(config.year.timezone || "") : "",
    pinState: config && config.centre && typeof config.centre.publicKey === "string" && config.centre.publicKey ? "pinned" : "closed",
    baseUrl, kind,
  };
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(canonical)));
  const configHash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const out = await verifiedAct("centre.instances.register", { instanceId, baseUrl, kind, configHash },
    (body) => api("centre.instances.register", { ...body, config }));
  if (!out || !out.ok) { if (out) $("mainMsg").textContent = out.error || "The console refused that."; return; }
  await loadInstances();
});
async function loadInstances() {
  const out = await api("centre.instances.list", {});
  if (!out.ok) return;
  $("instanceList").innerHTML = out.instances.map((i) => `
    <div class="card">
      <h2>${esc(i.programName)} <span class="pill ${esc(i.pinState)}">${esc(i.pinState)}</span></h2>
      <p>${esc(i.name)} · ${esc(i.domain)} · ${esc(i.timezone)}</p>
      <p>Health: ${i.health ? (i.health.ok ? "ok" : "not ok") + " — " + esc(i.health.detail || "") : "not read yet"}</p>
      ${i.health && i.health.counts ? `<pre>${esc(JSON.stringify(i.health.counts))}</pre>` : ""}
      <div class="row">
        <button data-act="refresh" data-id="${esc(i.id)}" ${i.pinState !== "pinned" ? "disabled" : ""}>Read Status</button>
        <button data-act="disable" data-id="${esc(i.id)}" ${i.pinState !== "pinned" ? "disabled" : ""}>Disable (Safety)</button>
        <button data-act="disableAbuse" data-id="${esc(i.id)}" ${i.pinState !== "pinned" ? "disabled" : ""}>Disable (Abuse)</button>
        <button data-act="reinstate" data-id="${esc(i.id)}" ${i.pinState !== "pinned" ? "disabled" : ""}>Reinstate</button>
        <button data-act="detail" data-id="${esc(i.id)}">Detail</button>
      </div>
    </div>`).join("") || "<div class='card'>No instances registered.</div>";
  for (const b of $("instanceList").querySelectorAll("button")) b.addEventListener("click", () => instanceAct(b.dataset.act, b.dataset.id));
}
async function instanceAct(act, instanceId) {
  $("mainMsg").textContent = "";
  if (act === "detail") {
    const out = await api("centre.instances.get", { instanceId });
    if (out.ok) $("instanceDetail").innerHTML = `<div class="card"><h2>${esc(out.instance.programName)}</h2><pre>${esc(JSON.stringify({ deliveries: out.deliveries }, null, 2))}</pre></div>`;
    return;
  }
  if (act === "refresh") {
    const out = await verifiedAct("centre.instances.refresh", { instanceId }, (body) => api("centre.instances.refresh", body));
    if (out && out.ok) await loadInstances();
    return;
  }
  if (act === "disable" || act === "disableAbuse") {
    const reason = act === "disable" ? "safety" : "abuse";
    const out = await verifiedAct("centre.disable.issue", { instanceId, reason }, (body) => api("centre.disable.issue", body));
    if (out && out.ok) { $("mainMsg").textContent = `Disable: ${out.outcome}${out.refusal ? " — " + out.refusal : ""}`; await loadInstances(); }
    return;
  }
  if (act === "reinstate") {
    /* The verification binds the specific disable being lifted: the page
     * reads the console's disable record first and names its instruction. */
    const list = await api("centre.disable.list", { instanceId });
    const standing = list.ok && Array.isArray(list.disables) ? list.disables.find((d) => d.outcome === "applied") : null;
    if (!standing) { $("mainMsg").textContent = "No applied disable stands for this instance."; return; }
    const out = await verifiedAct("centre.disable.reinstate", { instanceId, disableInstructionId: standing.instruction_id }, (body) => api("centre.disable.reinstate", body));
    if (out && out.ok) { $("mainMsg").textContent = `Reinstate: ${out.outcome}${out.refusal ? " — " + out.refusal : ""}`; await loadInstances(); }
  }
}

/* ---- passkeys ---- */
async function loadPasskeys() {
  const out = await api("centre.passkeys.list", {});
  if (!out.ok) return;
  $("passkeyList").innerHTML = out.passkeys.length
    ? out.passkeys.map((p) => `<p>${esc(p.label || "Passkey")} — enrolled ${esc(p.createdAt || "")} <button data-remove="${esc(p.id)}">Remove</button></p>`).join("")
    : "<p>No passkey enrolled yet. Until you enrol one, the acts that need verification wait.</p>";
  for (const b of $("passkeyList").querySelectorAll("button")) b.addEventListener("click", async () => {
    const out2 = await api("centre.passkeys.remove", { id: b.dataset.remove });
    if (!out2.ok) $("mainMsg").textContent = out2.error; else await loadPasskeys();
  });
}
$("addPasskey").addEventListener("click", async () => {
  const opts = await api("centre.passkeys.registerOptions", {});
  if (!opts.ok) { $("mainMsg").textContent = opts.error; return; }
  const pk = opts.publicKey;
  try {
    const cred = await navigator.credentials.create({ publicKey: {
      challenge: b64uToBuf(pk.challenge), rp: pk.rp, timeout: pk.timeout, attestation: pk.attestation,
      pubKeyCredParams: pk.pubKeyCredParams,
      user: { id: b64uToBuf(pk.user.id), name: pk.user.name, displayName: pk.user.displayName },
      authenticatorSelection: pk.authenticatorSelection,
      excludeCredentials: (pk.excludeCredentials || []).map((c) => ({ type: "public-key", id: b64uToBuf(c.id), transports: c.transports || [] })),
    } });
    const out = await api("centre.passkeys.registerFinish", { credential: credToJson(cred) });
    if (!out.ok) $("mainMsg").textContent = out.error; else await loadPasskeys();
  } catch { $("mainMsg").textContent = "The passkey enrolment was cancelled."; }
});

/* ---- admins + audit ---- */
async function loadAdmins() {
  const out = await api("centre.admins.list", {});
  if (!out.ok) return;
  $("adminList").innerHTML = `<table><tr><th>Name</th><th>Email</th><th>Status</th><th></th></tr>${out.admins.map((a) => `<tr><td>${esc(a.name)}</td><td>${esc(a.email)}</td><td>${esc(a.status)}</td><td>${a.status === "active" ? `<button data-revoke="${esc(a.id)}">Revoke</button>` : ""}</td></tr>`).join("")}</table>`;
  for (const b of $("adminList").querySelectorAll("button")) b.addEventListener("click", async () => {
    /* Revoking an admin is a verified act, bound to that admin's id. */
    const out2 = await verifiedAct("centre.admins.revoke", { adminId: b.dataset.revoke }, (body) => api("centre.admins.revoke", body));
    if (!out2 || !out2.ok) { if (out2) $("mainMsg").textContent = out2.error; } else await loadAdmins();
  });
}
async function loadAudit() {
  const out = await api("centre.audit.list", { limit: 100 });
  if (!out.ok) return;
  $("auditList").innerHTML = `<table><tr><th>When</th><th>Admin</th><th>Action</th><th>Target</th></tr>${out.entries.map((e) => `<tr><td>${esc(e.at)}</td><td>${esc(e.admin_name)}</td><td>${esc(e.action)}</td><td>${esc(e.target || "")}</td></tr>`).join("")}</table>`;
}

/* ---- start ---- */
(async () => {
  const out = await api("centre.me", {});
  if (out.ok && out.admin) await enter(out.admin); else show("viewSignin");
})();
