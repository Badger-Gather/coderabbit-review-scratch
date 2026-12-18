/* The centre console's client (multi-campus Phase 5). One small page: sign in,
 * set your own password, then work in sections. Every section is a renderer in
 * SECTIONS; later workstreams add theirs here. The client holds no state that
 * matters — the console server is the record.
 *
 * Every word the page shows is a console text line (console/lib/text.mjs):
 * the server serves the page with the current lines in it, and t() reads
 * them from there. Lines a platform admin has edited show their wording;
 * the rest show the defaults. Data — names, dates, domains, instance-made
 * details — is never a text line and renders as itself. */
"use strict";

const $ = (id) => document.getElementById(id);
const state = { admin: null, section: "instances", tutorial: null };

const T = window.__CONSOLE_TEXTS__ || {};
function t(key, params = {}) {
  const raw = key in T ? T[key] : key;
  return String(raw).replace(/\{(\w+)\}/g, (m, name) => (name in params ? String(params[name]) : m));
}
async function refreshTexts() {
  try {
    const { texts } = await api("console.text.get");
    for (const k of Object.keys(T)) delete T[k];
    Object.assign(T, texts);
  } catch { /* the served lines stand */ }
  applyStaticTexts();
}
function applyStaticTexts() {
  document.title = t("brand.title");
  const brand = $("brand");
  if (brand && brand.childNodes[0]) brand.childNodes[0].nodeValue = `${t("brand.name")} `;
  document.querySelectorAll("[data-t]").forEach((el) => { el.textContent = t(el.dataset.t); });
}

async function api(action, fields = {}) {
  const res = await fetch("/api", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action, ...fields }),
  });
  const data = await res.json().catch(() => ({}));
  if (!data.ok) {
    const err = new Error(data.error || t("common.refused"));
    err.code = data.code;
    /* The passkey refusals' flags ride beside the words, as Connect's do:
     * the page keys its pop-ups on them, never on the wording. */
    for (const flag of ["reauthRequired", "enrolRequired", "verificationRequired"]) {
      if (data[flag]) err[flag] = true;
    }
    throw err;
  }
  return data;
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function when(ts) {
  if (!ts) return "—";
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? String(ts) : d.toLocaleString();
}

function show(view) {
  for (const id of ["signin-view", "password-view", "shell"]) $(id).hidden = id !== view;
  $("who").hidden = !state.admin;
  if (state.admin) $("who-name").textContent = state.admin.name;
}

/* ---------- sections ---------- */

async function renderAudit(el) {
  el.innerHTML = `<h1>${esc(t("audit.heading"))}</h1><p class='muted'>${esc(t("audit.intro"))}</p>`;
  const { entries } = await api("console.audit.list", { limit: 150 });
  const rows = entries.map((e) => `<tr><td>${esc(when(e.at))}</td><td>${esc(e.admin_name)}</td><td>${esc(e.action)}</td><td>${esc(e.target || "")}</td><td class="small">${esc(JSON.stringify(e.details || {}))}</td></tr>`).join("");
  el.innerHTML += `<table><thead><tr><th>${esc(t("audit.colWhen"))}</th><th>${esc(t("audit.colAdmin"))}</th><th>${esc(t("audit.colAction"))}</th><th>${esc(t("audit.colTarget"))}</th><th>${esc(t("audit.colDetails"))}</th></tr></thead><tbody>${rows || `<tr><td colspan='5'>${esc(t("audit.empty"))}</td></tr>`}</tbody></table>`;
}

async function renderAdmins(el) {
  el.innerHTML = `<h1>${esc(t("admins.heading"))}</h1><p class='muted'>${esc(t("admins.intro"))}</p>`;
  const { admins } = await api("console.admins.list");
  const rows = admins.map((a) => `<tr>
    <td>${esc(a.name)}</td><td>${esc(a.email)}</td>
    <td><span class="pill ${a.status === "active" ? "good" : "bad"}">${esc(t(`admins.status.${a.status}`))}</span></td>
    <td>${a.status === "active" && a.id !== state.admin.id ? `<button type="button" class="danger" data-revoke="${esc(a.id)}">${esc(t("admins.revoke"))}</button>` : ""}</td>
  </tr>`).join("");
  el.innerHTML += `<table><thead><tr><th>${esc(t("admins.colName"))}</th><th>${esc(t("admins.colEmail"))}</th><th>${esc(t("admins.colStatus"))}</th><th></th></tr></thead><tbody>${rows}</tbody></table>`;
  el.querySelectorAll("[data-revoke]").forEach((b) => b.addEventListener("click", async () => {
    const target = admins.find((a) => a.id === b.dataset.revoke);
    if (!window.confirm(t("admins.revokeConfirm", { name: target.name }))) return;
    await api("console.admins.revoke", { adminId: target.id });
    renderAdmins(el);
  }));
  await renderPasskeys(el);
}

/* ---------- your passkeys ----------
 * The admin's own passkeys: enrolled here, removed here. Adding or removing
 * one needs the session's proof to be fresh; a stale press opens the
 * re-proof pop-up (below) and the change goes through on the same session —
 * Connect's pattern, carried over whole. */
async function renderPasskeys(el) {
  const panel = document.createElement("div");
  panel.className = "panel";
  panel.innerHTML = `<h2>${esc(t("passkey.heading"))}</h2><p class='muted'>${esc(t("passkey.intro"))}</p>`;
  const { passkeys } = await api("console.passkeys.list");
  if (passkeys.length) {
    const rows = passkeys.map((pk) => `<tr>
      <td>${esc(pk.label)}</td>
      <td>${esc(when(pk.createdAt))}</td>
      <td>${esc(pk.lastUsedAt ? when(pk.lastUsedAt) : "—")}</td>
      <td><button type="button" class="danger" data-pk-remove="${esc(pk.id)}">${esc(t("passkey.remove"))}</button></td>
    </tr>`).join("");
    panel.innerHTML += `<table><thead><tr><th>${esc(t("passkey.colLabel"))}</th><th>${esc(t("passkey.colCreated"))}</th><th>${esc(t("passkey.colLastUsed"))}</th><th></th></tr></thead><tbody>${rows}</tbody></table>`;
  } else {
    panel.innerHTML += `<p>${esc(t("passkey.none"))}</p>`;
  }
  const add = document.createElement("button");
  add.type = "button";
  add.className = "primary";
  add.textContent = t("passkey.add");
  add.addEventListener("click", async () => {
    add.disabled = true;
    try { if (await enrolPasskey()) renderAdmins(el); } catch (e) { window.alert(e.message); }
    add.disabled = false;
  });
  panel.appendChild(add);
  panel.querySelectorAll("[data-pk-remove]").forEach((b) => b.addEventListener("click", async () => {
    if (!window.confirm(t("passkey.removeConfirm"))) return;
    try { await removeOwnPasskey(b.dataset.pkRemove); renderAdmins(el); }
    catch (e) { window.alert(e.message); }
  }));
  el.appendChild(panel);
}

async function removeOwnPasskey(id) {
  try { await api("console.passkeys.remove", { id }); }
  catch (e) {
    if (!e.reauthRequired) throw e;
    if (!(await reprove())) return;
    await api("console.passkeys.remove", { id });
  }
}

/* ---------- passkeys: ceremonies, the step-up, the pop-ups ----------
 * Modelled on Badger Supports Connect's passkey client, as the server is on
 * its actions. A verified act is one call: ask the console for a challenge
 * bound to the act and its parameters, run the authenticator in place (the
 * waiting card below is this page's half of the prompt; the browser's own
 * sheet is the other), then send the act with the assertion riding on it.
 * A cancelled prompt resolves to nothing: no act was sent, nothing was
 * signed, and the section simply stands as it was. An admin with no
 * passkey meets the enrolment prompt first; enrolling and then pressing
 * the act again is the whole of it. */
const b64uToBuf = (v) => {
  const str = String(v || "").replace(/-/g, "+").replace(/_/g, "/");
  const padded = str.padEnd(Math.ceil(str.length / 4) * 4, "=");
  const bin = atob(padded);
  const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u.buffer;
};
const bufToB64u = (buf) => {
  if (!buf) return "";
  const u = new Uint8Array(buf);
  let str = "";
  for (const x of u) str += String.fromCharCode(x);
  return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
function decodeGetOptions(publicKey) {
  return { ...publicKey, challenge: b64uToBuf(publicKey.challenge),
    allowCredentials: (publicKey.allowCredentials || []).map((c) => ({ ...c, id: b64uToBuf(c.id) })) };
}
function decodeCreateOptions(publicKey) {
  return { ...publicKey, challenge: b64uToBuf(publicKey.challenge),
    user: { ...publicKey.user, id: b64uToBuf(publicKey.user.id) },
    excludeCredentials: (publicKey.excludeCredentials || []).map((c) => ({ ...c, id: b64uToBuf(c.id) })) };
}
function credentialJson(cred, kind) {
  const out = { id: cred.id, rawId: bufToB64u(cred.rawId), type: cred.type, response: {} };
  if (kind === "create") {
    out.response.attestationObject = bufToB64u(cred.response.attestationObject);
    out.response.clientDataJSON = bufToB64u(cred.response.clientDataJSON);
    out.response.transports = typeof cred.response.getTransports === "function" ? cred.response.getTransports() : [];
  } else {
    out.response.authenticatorData = bufToB64u(cred.response.authenticatorData);
    out.response.clientDataJSON = bufToB64u(cred.response.clientDataJSON);
    out.response.signature = bufToB64u(cred.response.signature);
    out.response.userHandle = cred.response.userHandle ? bufToB64u(cred.response.userHandle) : "";
  }
  return out;
}

function showOverlay(html) {
  let ov = $("overlay");
  if (!ov) {
    ov = document.createElement("div");
    ov.id = "overlay";
    ov.className = "overlay";
    document.body.appendChild(ov);
  }
  ov.innerHTML = `<div class="sheet">${html}</div>`;
  ov.hidden = false;
  return ov;
}
function hideOverlay() {
  const ov = $("overlay");
  if (ov) { ov.hidden = true; ov.innerHTML = ""; }
}

/* Run one ceremony against already-issued options, with the waiting card up.
 * Answers the credential JSON, or null when the person cancels — a cancelled
 * ceremony changes nothing, here or on the server. */
async function ceremonyWith(publicKey, kind) {
  const ctrl = new AbortController();
  const ov = showOverlay(`<p>${esc(t("passkey.waiting"))}</p>
    <div class="row"><button type="button" id="ov-cancel">${esc(t("passkey.cancel"))}</button></div>`);
  ov.querySelector("#ov-cancel").addEventListener("click", () => ctrl.abort());
  try {
    const cred = kind === "create"
      ? await navigator.credentials.create({ publicKey: decodeCreateOptions(publicKey), signal: ctrl.signal })
      : await navigator.credentials.get({ publicKey: decodeGetOptions(publicKey), signal: ctrl.signal });
    return cred ? credentialJson(cred, kind) : null;
  } catch (e) {
    if (e && (e.name === "NotAllowedError" || e.name === "AbortError")) return null;
    throw e;
  } finally { hideOverlay(); }
}

/* Enrol a passkey for the signed-in admin. A stale session opens the
 * re-proof pop-up first, and enrolment proceeds on the same session. */
async function enrolPasskey() {
  let opts;
  try { opts = await api("console.passkeys.registerOptions"); }
  catch (e) {
    if (!e.reauthRequired) throw e;
    if (!(await reprove())) return false;
    return enrolPasskey();
  }
  const cred = await ceremonyWith(opts.publicKey, "create");
  if (!cred) return false;
  await api("console.passkeys.registerFinish", { credential: cred });
  return true;
}

/* The enrolment prompt a verified act raises when the admin holds no
 * passkey yet: enrol now and the act goes ahead, or not now and it waits. */
function enrolPrompt() {
  return new Promise((resolve) => {
    const ov = showOverlay(`<h2>${esc(t("passkey.enrolHeading"))}</h2><p>${esc(t("passkey.enrolBody"))}</p>
      <div class="row"><button type="button" class="primary" id="ov-enrol">${esc(t("passkey.enrolNow"))}</button>
      <button type="button" id="ov-notnow">${esc(t("passkey.notNow"))}</button></div>`);
    ov.querySelector("#ov-notnow").addEventListener("click", () => { hideOverlay(); resolve(false); });
    ov.querySelector("#ov-enrol").addEventListener("click", async () => {
      hideOverlay();
      try { resolve(await enrolPasskey()); } catch (e) { window.alert(e.message); resolve(false); }
    });
  });
}

/* The re-proof pop-up: prove it is you, in place — with your password, or
 * with a passkey you already hold — and the refused change proceeds on this
 * session. A failed proof stays in the pop-up; closing it changes nothing. */
async function reprove() {
  const { passkeys } = await api("console.passkeys.list").catch(() => ({ passkeys: [] }));
  return new Promise((resolve) => {
    const ov = showOverlay(`<h2>${esc(t("passkey.reproofHeading"))}</h2><p>${esc(t("passkey.reproofBody"))}</p>
      <label>${esc(t("passkey.reproofPasswordLabel"))} <input type="password" id="ov-password" autocomplete="current-password"></label>
      <p class="error" id="ov-error" role="alert" hidden></p>
      <div class="row"><button type="button" class="primary" id="ov-bypassword">${esc(t("passkey.reproofSubmit"))}</button>
      ${passkeys.length ? `<button type="button" id="ov-bypasskey">${esc(t("passkey.reproofPasskey"))}</button>` : ""}
      <button type="button" class="quiet" id="ov-close">${esc(t("passkey.cancel"))}</button></div>`);
    const err = ov.querySelector("#ov-error");
    const showErr = (e) => { err.textContent = e.message; err.hidden = false; };
    ov.querySelector("#ov-close").addEventListener("click", () => { hideOverlay(); resolve(false); });
    ov.querySelector("#ov-bypassword").addEventListener("click", async () => {
      err.hidden = true;
      try {
        await api("console.verify.password", { password: ov.querySelector("#ov-password").value });
        hideOverlay(); resolve(true);
      } catch (e) { showErr(e); }
    });
    const byPk = ov.querySelector("#ov-bypasskey");
    if (byPk) byPk.addEventListener("click", async () => {
      err.hidden = true;
      try {
        const opts = await api("console.verify.passkeyOptions");
        const cred = await ceremonyWith(opts.publicKey, "get");
        if (!cred) return;
        await api("console.verify.passkeyFinish", { credential: cred });
        hideOverlay(); resolve(true);
      } catch (e) { showErr(e); }
    });
  });
}

/* The parameters each act's verification binds — the same fields, in the
 * same order, as the server's table (console/lib/passkeys.mjs). */
const VERIFY_PARAMS = {
  "console.disable.issue": (f) => ({ instanceId: f.instanceId, email: f.email, reason: f.reason }),
  "console.disable.reinstate": (f) => ({ instanceId: f.instanceId, instructionId: f.instructionId }),
  "console.instances.refresh": (f) => ({ instanceId: f.instanceId }),
  "console.releases.check": (f) => ({ instanceId: f.instanceId }),
  "console.shares.decide": (f) => ({ requestId: f.requestId, approve: true }),
  "console.shares.retire": (f) => ({ requestId: f.requestId }),
};
/* Send one verified act. Answers the act's result, or null when the person
 * cancelled the prompt or put off enrolling — in both cases nothing ran. */
async function verifiedAct(act, fields) {
  let opts;
  try { opts = await api("console.verify.options", { act, params: VERIFY_PARAMS[act](fields) }); }
  catch (e) {
    if (!e.enrolRequired) throw e;
    if (!(await enrolPrompt())) return null;
    return verifiedAct(act, fields);
  }
  const assertion = await ceremonyWith(opts.publicKey, "get");
  if (!assertion) return null;
  return api(act, { ...fields, assertion });
}

/* ---------- instances (W2) ---------- */

async function renderInstances(el) {
  el.innerHTML = `<h1>${esc(t("instances.heading"))}</h1>`;
  const { instances } = await api("console.instances.list");
  const rows = instances.map((i) => {
    const h = i.health;
    const pill = i.readOnly ? `<span class="pill plain">${esc(t("instances.healthReadOnly"))}</span>`
      : h ? `<span class="pill ${h.ok ? "good" : "bad"}">${esc(t(h.ok ? "instances.healthOk" : "instances.healthBad"))}</span>`
      : `<span class="pill warn">${esc(t("instances.healthNone"))}</span>`;
    return `<tr>
      <td><strong>${esc(i.programName)}</strong><br><span class="small muted">${esc(i.name)}</span></td>
      <td>${esc(i.domain)}<br><span class="small muted">${esc(i.timezone)}</span></td>
      <td>${esc(i.kind)}${i.releaseTag ? `<br><span class="small">${esc(t("instances.releaseLine", { tag: i.releaseTag }))}</span>` : ""}</td>
      <td>${pill}${h && h.detail ? `<br><span class="small">${esc(h.detail)}</span>` : ""}${h ? `<br><span class="small muted">${esc(t("instances.readLine", { when: when(h.at) }))}</span>` : ""}</td>
      <td>${i.readOnly ? "" : `<button type="button" data-refresh="${esc(i.id)}">${esc(t("instances.readStatus"))}</button>`}</td>
    </tr>`;
  }).join("");
  el.innerHTML += `<table><thead><tr><th>${esc(t("instances.colProgram"))}</th><th>${esc(t("instances.colDomain"))}</th><th>${esc(t("instances.colKind"))}</th><th>${esc(t("instances.colHealth"))}</th><th></th></tr></thead><tbody>${rows || `<tr><td colspan='5'>${esc(t("instances.empty"))}</td></tr>`}</tbody></table>`;
  el.querySelectorAll("[data-refresh]").forEach((b) => b.addEventListener("click", async () => {
    b.disabled = true;
    try { await verifiedAct("console.instances.refresh", { instanceId: b.dataset.refresh }); }
    catch (e) { window.alert(e.message); }
    renderInstances(el);
  }));
  const form = document.createElement("form");
  form.className = "panel";
  form.innerHTML = `<h2>${esc(t("instances.registerHeading"))}</h2>
    <label>${esc(t("instances.configLabel"))} <textarea id="reg-config" rows="6" required></textarea></label>
    <label>${esc(t("instances.baseUrlLabel"))} <input id="reg-base" placeholder="${esc(t("instances.baseUrlPlaceholder"))}"></label>
    <label>${esc(t("instances.kindLabel"))} <select id="reg-kind"><option value="netlify">${esc(t("instances.kindNetlify"))}</option><option value="local">${esc(t("instances.kindLocal"))}</option></select></label>
    <p class="error" id="reg-error" role="alert" hidden></p>
    <button type="submit" class="primary">${esc(t("instances.registerSubmit"))}</button>`;
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    try {
      await api("console.instances.register", { config: $("reg-config").value, baseUrl: $("reg-base").value, kind: $("reg-kind").value });
      renderInstances(el);
    } catch (e) { const p = $("reg-error"); p.textContent = e.message; p.hidden = false; }
  });
  el.appendChild(form);
}

/* ---------- shares (W3) ---------- */

async function renderShares(el) {
  el.innerHTML = `<h1>${esc(t("shares.heading"))}</h1>`;
  const [{ requests }, { instances }] = await Promise.all([api("console.shares.list"), api("console.instances.list")]);
  const nameOf = (id) => (instances.find((i) => i.id === id) || {}).programName || id;
  const pending = requests.filter((r) => r.status === "pending");
  const decided = requests.filter((r) => r.status !== "pending");
  const resList = (r) => r.resources.map((x) => esc(x.name || x.title || x.id)).join(", ") || "—";
  el.innerHTML += pending.length ? pending.map((r) => `<div class="panel">
      <div class="row"><strong>${esc(nameOf(r.instanceId))}</strong><span class="pill warn">${esc(t("shares.status.pending"))}</span><span class="muted small">${esc(t("shares.submittedLine", { when: when(r.requestedAt) }))}</span></div>
      <p>${resList(r)}</p>
      <div class="row">
        <button type="button" class="primary" data-approve="${esc(r.id)}">${esc(t("shares.approve"))}</button>
        <button type="button" data-decline="${esc(r.id)}">${esc(t("shares.decline"))}</button>
      </div>
    </div>`).join("") : `<p class="muted">${esc(t("shares.nonePending"))}</p>`;
  if (decided.length) {
    const rows = decided.map((r) => `<tr><td>${esc(nameOf(r.instanceId))}</td><td>${resList(r)}</td>
      <td><span class="pill ${r.status === "approved" ? "good" : r.status === "retired" ? "plain" : "bad"}">${esc(t(`shares.status.${r.status}`))}</span></td>
      <td>${esc(r.decidedBy || "")}<br><span class="small muted">${esc(when(r.decidedAt))}</span></td>
      <td>${r.status === "approved" ? `<button type="button" data-retire="${esc(r.id)}">${esc(t("shares.retire"))}</button>` : ""}</td></tr>`).join("");
    el.innerHTML += `<h2>${esc(t("shares.decidedHeading"))}</h2><table><thead><tr><th>${esc(t("shares.colCampus"))}</th><th>${esc(t("shares.colResources"))}</th><th>${esc(t("shares.colState"))}</th><th>${esc(t("shares.colDecidedBy"))}</th><th></th></tr></thead><tbody>${rows}</tbody></table>`;
  }
  const form = document.createElement("form");
  form.className = "panel";
  form.innerHTML = `<h2>${esc(t("shares.recordHeading"))}</h2>
    <label>${esc(t("shares.fromLabel"))} <select id="sh-inst">${instances.filter((i) => !i.readOnly).map((i) => `<option value="${esc(i.id)}">${esc(i.programName)}</option>`).join("")}</select></label>
    <label>${esc(t("shares.packageLabel"))} <textarea id="sh-pkg" rows="6" required></textarea></label>
    <p class="error" id="sh-error" role="alert" hidden></p>
    <button type="submit" class="primary">${esc(t("shares.recordSubmit"))}</button>`;
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    try { await api("console.shares.import", { instanceId: $("sh-inst").value, pkg: $("sh-pkg").value }); renderShares(el); }
    catch (e) { const p = $("sh-error"); p.textContent = e.message; p.hidden = false; }
  });
  el.appendChild(form);
  el.querySelectorAll("[data-approve]").forEach((b) => b.addEventListener("click", async () => {
    b.disabled = true;
    try { const out = await verifiedAct("console.shares.decide", { requestId: b.dataset.approve, approve: true }); if (out) renderShares(el); }
    catch (e) { window.alert(e.message); }
    b.disabled = false;
  }));
  el.querySelectorAll("[data-decline]").forEach((b) => b.addEventListener("click", async () => {
    try { await api("console.shares.decide", { requestId: b.dataset.decline, approve: false }); renderShares(el); }
    catch (e) { window.alert(e.message); }
  }));
  el.querySelectorAll("[data-retire]").forEach((b) => b.addEventListener("click", async () => {
    if (!window.confirm(t("shares.retireConfirm"))) return;
    try { const out = await verifiedAct("console.shares.retire", { requestId: b.dataset.retire }); if (out) renderShares(el); }
    catch (e) { window.alert(e.message); }
  }));
}

/* ---------- disables (W4) ---------- */

async function renderDisables(el) {
  el.innerHTML = `<h1>${esc(t("disables.heading"))}</h1><p class='muted'>${esc(t("disables.intro"))}</p>`;
  const { instances } = await api("console.instances.list");
  const targets = instances.filter((i) => !i.readOnly);
  const form = document.createElement("form");
  form.className = "panel";
  form.innerHTML = `<h2>${esc(t("disables.issueHeading"))}</h2>
    <label>${esc(t("disables.instanceLabel"))} <select id="dis-inst">${targets.map((i) => `<option value="${esc(i.id)}">${esc(i.programName)}</option>`).join("")}</select></label>
    <label>${esc(t("disables.emailLabel"))} <input type="email" id="dis-email" required></label>
    <label>${esc(t("disables.reasonLabel"))} <select id="dis-reason"><option value="safety">${esc(t("disables.reasonSafety"))}</option><option value="abuse">${esc(t("disables.reasonAbuse"))}</option></select></label>
    <p class="error" id="dis-error" role="alert" hidden></p>
    <p id="dis-result" hidden></p>
    <button type="submit" class="primary">${esc(t("disables.submit"))}</button>`;
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const err = $("dis-error"); err.hidden = true;
    try {
      const out = await verifiedAct("console.disable.issue", { instanceId: $("dis-inst").value, email: $("dis-email").value, reason: $("dis-reason").value });
      if (!out) return;
      const p = $("dis-result");
      p.textContent = out.outcome === "applied" ? t("disables.applied") : t("disables.refused", { refusal: out.refusal || "unknown" });
      p.hidden = false;
      loadList();
    } catch (e) { err.textContent = e.message; err.hidden = false; }
  });
  el.appendChild(form);
  const listWrap = document.createElement("div");
  el.appendChild(listWrap);
  async function loadList() {
    const id = $("dis-inst").value;
    if (!id) { listWrap.innerHTML = ""; return; }
    const { disables } = await api("console.disable.list", { instanceId: id });
    const rows = disables.map((d) => `<tr><td>${esc(d.email)}</td><td>${esc(t(`disables.reasonWord.${d.reason}`))}</td><td>${esc(d.admin_name)}</td>
      <td>${esc(when(d.issued_at))}</td>
      <td><span class="pill ${d.outcome === "applied" ? "bad" : d.outcome === "reinstated" ? "good" : "warn"}">${esc(t(`disables.outcome.${d.outcome}`))}</span>${d.refusal ? `<br><span class="small">${esc(d.refusal)}</span>` : ""}</td>
      <td>${d.outcome === "applied" ? `<button type="button" data-reinstate="${esc(d.instruction_id)}">${esc(t("disables.reinstate"))}</button>` : ""}</td></tr>`).join("");
    listWrap.innerHTML = `<h2>${esc(t("disables.listHeading"))}</h2><table><thead><tr><th>${esc(t("disables.colAccount"))}</th><th>${esc(t("disables.colReason"))}</th><th>${esc(t("disables.colIssuedBy"))}</th><th>${esc(t("disables.colWhen"))}</th><th>${esc(t("disables.colOutcome"))}</th><th></th></tr></thead><tbody>${rows || `<tr><td colspan='6'>${esc(t("disables.empty"))}</td></tr>`}</tbody></table>`;
    listWrap.querySelectorAll("[data-reinstate]").forEach((b) => b.addEventListener("click", async () => {
      try { const out = await verifiedAct("console.disable.reinstate", { instanceId: id, instructionId: b.dataset.reinstate }); if (out) loadList(); }
      catch (e) { window.alert(e.message); }
    }));
  }
  $("dis-inst").addEventListener("change", loadList);
  loadList();
}

/* ---------- releases (W5) ---------- */

async function renderReleases(el) {
  el.innerHTML = `<h1>${esc(t("releases.heading"))}</h1><p class='muted'>${esc(t("releases.intro"))}</p>`;
  const [{ releases, holds }, { instances }] = await Promise.all([api("console.releases.list"), api("console.instances.list")]);
  const nameOf = (id) => (instances.find((i) => i.id === id) || {}).programName || id;
  const heldIds = new Set(holds.map((h) => h.instanceId));
  for (const rel of releases) {
    const rows = rel.instances.map((r) => `<tr><td>${esc(nameOf(r.instanceId))}</td>
      <td><span class="pill ${r.status === "verified" ? "good" : "plain"}">${esc(t(`releases.status.${r.status}`))}</span></td>
      <td>${esc(r.offeredBy)}<br><span class="small muted">${esc(when(r.offeredAt))}</span></td>
      <td class="small">${esc(r.detail || "")}</td>
      <td><button type="button" data-check="${esc(r.instanceId)}">${esc(t("releases.checkStatus"))}</button></td></tr>`).join("");
    el.innerHTML += `<h2>${esc(rel.tag)}</h2>${rel.notes ? `<p class="muted">${esc(rel.notes)}</p>` : ""}
      <table><thead><tr><th>${esc(t("releases.colInstance"))}</th><th>${esc(t("releases.colState"))}</th><th>${esc(t("releases.colOfferedBy"))}</th><th>${esc(t("releases.colDetail"))}</th><th></th></tr></thead><tbody>${rows || `<tr><td colspan='5'>${esc(t("releases.notOffered"))}</td></tr>`}</tbody></table>
      <form class="panel" data-offer="${esc(rel.tag)}"><div class="row">
        <label>${esc(t("releases.offerTo"))} <select data-offer-inst>${instances.filter((i) => !i.readOnly).map((i) => `<option value="${esc(i.id)}">${esc(i.programName)}${heldIds.has(i.id) ? esc(t("releases.onHoldSuffix")) : ""}</option>`).join("")}</select></label>
        <button type="submit" class="primary">${esc(t("releases.offerSubmit", { tag: rel.tag }))}</button>
      </div></form>`;
  }
  const cut = document.createElement("form");
  cut.className = "panel";
  cut.innerHTML = `<h2>${esc(t("releases.cutHeading"))}</h2>
    <label>${esc(t("releases.tagLabel"))} <input id="rel-tag" placeholder="${esc(t("releases.tagPlaceholder"))}" required></label>
    <label>${esc(t("releases.notesLabel"))} <input id="rel-notes"></label>
    <p class="error" id="rel-error" role="alert" hidden></p>
    <button type="submit" class="primary">${esc(t("releases.cutSubmit"))}</button>`;
  cut.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    try { await api("console.releases.create", { tag: $("rel-tag").value, notes: $("rel-notes").value }); renderReleases(el); }
    catch (e) { const p = $("rel-error"); p.textContent = e.message; p.hidden = false; }
  });
  el.appendChild(cut);
  const holdForm = document.createElement("form");
  holdForm.className = "panel";
  holdForm.innerHTML = `<h2>${esc(t("releases.holdsHeading"))}</h2>
    <label>${esc(t("releases.instanceLabel"))} <select id="hold-inst">${instances.filter((i) => !i.readOnly).map((i) => `<option value="${esc(i.id)}">${esc(i.programName)}</option>`).join("")}</select></label>
    <label>${esc(t("releases.reasonLabel"))} <input id="hold-reason"></label>
    <div class="row"><button type="submit" class="danger" data-hold="1">${esc(t("releases.setHold"))}</button><button type="submit" data-hold="0">${esc(t("releases.liftHold"))}</button></div>
    <p class="error" id="hold-error" role="alert" hidden></p>`;
  holdForm.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const held = ev.submitter && ev.submitter.dataset.hold === "1";
    try { await api("console.releases.hold", { instanceId: $("hold-inst").value, held, reason: $("hold-reason").value }); renderReleases(el); }
    catch (e) { const p = $("hold-error"); p.textContent = e.message; p.hidden = false; }
  });
  el.appendChild(holdForm);
  if (holds.length) {
    const list = document.createElement("p");
    list.innerHTML = holds.map((h) => `<span class="pill warn">${esc(t("releases.onHold", { name: nameOf(h.instanceId) }))}</span> <span class="small muted">${esc(t("releases.holdMeta", { reason: h.reason, by: h.setBy, when: when(h.setAt) }))}</span>`).join("<br>");
    el.appendChild(list);
  }
  el.querySelectorAll("[data-offer]").forEach((f) => f.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const inst = f.querySelector("[data-offer-inst]").value;
    try { await api("console.releases.offer", { instanceId: inst, tag: f.dataset.offer }); renderReleases(el); }
    catch (e) { window.alert(e.message); }
  }));
  el.querySelectorAll("[data-check]").forEach((b) => b.addEventListener("click", async () => {
    try { const out = await verifiedAct("console.releases.check", { instanceId: b.dataset.check }); if (out) renderReleases(el); }
    catch (e) { window.alert(e.message); }
  }));
}

/* ---------- backups (W6) ---------- */

async function renderBackups(el) {
  el.innerHTML = `<h1>${esc(t("backups.heading"))}</h1><p class='muted'>${esc(t("backups.intro"))}</p>`;
  const [{ backups, drills }, { instances }] = await Promise.all([api("console.backups.list"), api("console.instances.list")]);
  const nameOf = (id) => (instances.find((i) => i.id === id) || {}).programName || id;
  const rows = backups.map((b) => `<tr><td>${esc(nameOf(b.instanceId))}</td><td>${esc(when(b.at))}</td>
    <td class="small">${esc(b.location)}</td><td>${esc(b.recordedBy)}</td>
    <td>${b.verifiedAt ? `<span class="pill ${b.verifyOk ? "good" : "bad"}">${esc(t(b.verifyOk ? "backups.verified" : "backups.failed"))}</span><br><span class="small">${esc(b.detail || "")}</span>` : `<button type="button" data-verify="${esc(b.id)}">${esc(t("backups.verify"))}</button>`}</td></tr>`).join("");
  el.innerHTML += `<table><thead><tr><th>${esc(t("backups.colInstance"))}</th><th>${esc(t("backups.colWhen"))}</th><th>${esc(t("backups.colWhere"))}</th><th>${esc(t("backups.colRecordedBy"))}</th><th>${esc(t("backups.colVerification"))}</th></tr></thead><tbody>${rows || `<tr><td colspan='5'>${esc(t("backups.empty"))}</td></tr>`}</tbody></table>`;
  if (drills.length) {
    const drows = drills.map((d) => `<tr><td>${esc(nameOf(d.instanceId))}</td><td>${esc(when(d.at))}</td><td><span class="pill ${d.ok ? "good" : "bad"}">${esc(t(d.ok ? "backups.passed" : "backups.failed"))}</span></td><td class="small">${esc(d.detail || "")}</td><td>${esc(d.recordedBy)}</td></tr>`).join("");
    el.innerHTML += `<h2>${esc(t("backups.drillsHeading"))}</h2><table><thead><tr><th>${esc(t("backups.colInstance"))}</th><th>${esc(t("backups.colWhen"))}</th><th>${esc(t("backups.colOutcome"))}</th><th>${esc(t("backups.colDetail"))}</th><th>${esc(t("backups.colRecordedBy"))}</th></tr></thead><tbody>${drows}</tbody></table>`;
  }
  const form = document.createElement("form");
  form.className = "panel";
  form.innerHTML = `<h2>${esc(t("backups.recordHeading"))}</h2>
    <label>${esc(t("backups.instanceLabel"))} <select id="bk-inst">${instances.map((i) => `<option value="${esc(i.id)}">${esc(i.programName)}</option>`).join("")}</select></label>
    <label>${esc(t("backups.locationLabel"))} <input id="bk-loc" required placeholder="${esc(t("backups.locationPlaceholder"))}"></label>
    <label>${esc(t("backups.sizeLabel"))} <input id="bk-size" type="number" min="0"></label>
    <label>${esc(t("backups.shaLabel"))} <input id="bk-sha"></label>
    <p class="error" id="bk-error" role="alert" hidden></p>
    <div class="row"><button type="submit" class="primary">${esc(t("backups.recordSubmit"))}</button>
    <button type="button" id="bk-drill-ok">${esc(t("backups.drillPassedSubmit"))}</button>
    <button type="button" id="bk-drill-bad">${esc(t("backups.drillFailedSubmit"))}</button></div>`;
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    try {
      await api("console.backups.record", { instanceId: $("bk-inst").value, location: $("bk-loc").value, sizeBytes: $("bk-size").value ? Number($("bk-size").value) : null, sha: $("bk-sha").value });
      renderBackups(el);
    } catch (e) { const p = $("bk-error"); p.textContent = e.message; p.hidden = false; }
  });
  el.appendChild(form);
  form.querySelector("#bk-drill-ok").addEventListener("click", async () => { await api("console.backups.drill", { instanceId: $("bk-inst").value, ok: true, detail: "" }); renderBackups(el); });
  form.querySelector("#bk-drill-bad").addEventListener("click", async () => { await api("console.backups.drill", { instanceId: $("bk-inst").value, ok: false, detail: "" }); renderBackups(el); });
  el.querySelectorAll("[data-verify]").forEach((b) => b.addEventListener("click", async () => {
    try { await api("console.backups.verify", { backupId: b.dataset.verify }); renderBackups(el); }
    catch (e) { window.alert(e.message); }
  }));
}

/* ---------- onboarding pack (W7) ---------- */

async function renderPack(el) {
  el.innerHTML = `<h1>${esc(t("pack.heading"))}</h1><p class='muted'>${esc(t("pack.intro"))}</p>`;
  const { instances } = await api("console.instances.list");
  const targets = instances.filter((i) => !i.readOnly);
  const pick = document.createElement("div");
  pick.className = "panel";
  pick.innerHTML = `<label>${esc(t("pack.instanceLabel"))} <select id="pk-inst">${targets.map((i) => `<option value="${esc(i.id)}">${esc(i.programName)}</option>`).join("")}</select></label>`;
  el.appendChild(pick);
  const wrap = document.createElement("div");
  el.appendChild(wrap);
  async function load() {
    const id = $("pk-inst").value;
    if (!id) { wrap.innerHTML = ""; return; }
    const { version, items, complete } = await api("console.pack.get", { instanceId: id });
    const rows = items.map((i) => `<tr>
      <td><input type="checkbox" data-item="${esc(i.id)}" ${i.done ? "checked" : ""}></td>
      <td>${esc(i.label)}${i.kind === "placeholder" ? ` <span class="pill plain">${esc(t("pack.outsidePill"))}</span>` : ""}</td>
      <td class="small">${i.done ? `${esc(i.by || "")}<br>${esc(when(i.at))}` : ""}</td></tr>`).join("");
    wrap.innerHTML = `<p>${esc(t("pack.versionLine", { version }))} ${complete ? `<span class="pill good">${esc(t("pack.complete"))}</span>` : ""}</p>
      <table><thead><tr><th>${esc(t("pack.colDone"))}</th><th>${esc(t("pack.colStep"))}</th><th>${esc(t("pack.colCheckedBy"))}</th></tr></thead><tbody>${rows}</tbody></table>`;
    wrap.querySelectorAll("[data-item]").forEach((box) => box.addEventListener("change", async () => {
      try { await api("console.pack.check", { instanceId: id, itemId: box.dataset.item, done: box.checked }); load(); }
      catch (e) { window.alert(e.message); box.checked = !box.checked; }
    }));
  }
  $("pk-inst").addEventListener("change", load);
  load();
}

/* ---------- the text editor ----------
 * Every line the console shows, editable here. A save writes the line
 * under the admin's name (the server audits it) and the page picks the
 * new wording up at once; Reset removes the edit and the default stands
 * again. Placeholders are listed as information only — a save is never
 * refused because one is missing. */
async function renderText(el) {
  el.innerHTML = `<h1>${esc(t("editor.heading"))}</h1><p class='muted'>${esc(t("editor.intro"))}</p>`;
  const { lines } = await api("console.text.list");
  const groups = new Map();
  for (const line of lines) {
    const group = line.key.split(".")[0];
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(line);
  }
  for (const [group, groupLines] of groups) {
    const h = document.createElement("h2");
    h.textContent = group;
    el.appendChild(h);
    for (const line of groupLines) {
      const panel = document.createElement("div");
      panel.className = "panel";
      panel.innerHTML = `
        <div class="row"><strong>${esc(line.key)}</strong><span class="pill plain" data-badge>${esc(t(line.edited ? "editor.editedBadge" : "editor.defaultBadge"))}</span></div>
        <label><textarea rows="2">${esc(line.value)}</textarea></label>
        <p class="muted small">${esc(t("editor.defaultLine", { text: line.default }))}</p>
        ${line.placeholders.length ? `<p class="muted small">${esc(t("editor.placeholders", { list: line.placeholders.map((p) => `{${p}}`).join(", ") }))}</p>` : ""}
        <div class="row">
          <button type="button" class="primary" data-save>${esc(t("editor.save"))}</button>
          <button type="button" data-reset ${line.edited ? "" : "hidden"}>${esc(t("editor.reset"))}</button>
          <span class="small" data-status role="status"></span>
        </div>`;
      const area = panel.querySelector("textarea");
      const badge = panel.querySelector("[data-badge]");
      const resetBtn = panel.querySelector("[data-reset]");
      const status = panel.querySelector("[data-status]");
      panel.querySelector("[data-save]").addEventListener("click", async () => {
        status.textContent = "";
        try {
          await api("console.text.set", { key: line.key, value: area.value });
          line.edited = true;
          badge.textContent = t("editor.editedBadge");
          resetBtn.hidden = false;
          status.textContent = t("editor.saved");
          await refreshTexts();
        } catch (e) { window.alert(e.message); }
      });
      resetBtn.addEventListener("click", async () => {
        status.textContent = "";
        try {
          const out = await api("console.text.reset", { key: line.key });
          area.value = out.value;
          line.edited = false;
          badge.textContent = t("editor.defaultBadge");
          resetBtn.hidden = true;
          status.textContent = t("editor.saved");
          await refreshTexts();
        } catch (e) { window.alert(e.message); }
      });
      el.appendChild(panel);
    }
  }
}

/* ---------- tutorials ----------
 * The console's Help & Tutorials, after the instance portal's (its
 * tutorials.js / help.js): a list of walkthroughs, one per job, each an
 * ordered set of stops. A stop names the section it is shown on and its
 * words — tut.<id>.<stop>.heading / .body, with tut.<id>.title / .summary
 * on the list — and every word is a console text line, edited in Text
 * like any other. Starting a walk takes you to the first stop's section
 * and shows the stops one at a time in a card above it; a stop that names
 * another section takes you there as you reach it. A walk only shows you
 * where things are: it presses nothing and changes nothing. */
const TUTORIALS = [
  { "id": "signin", "stops": [
    { "section": "instances", "key": "name" },
    { "section": "admins", "key": "passkey" },
    { "section": "disables", "key": "verify" },
    { "section": "instances", "key": "doors" } ] },
  { "id": "register", "stops": [
    { "section": "instances", "key": "open" },
    { "section": "instances", "key": "form" },
    { "section": "instances", "key": "baseurl" },
    { "section": "instances", "key": "readonly" } ] },
  { "id": "health", "stops": [
    { "section": "instances", "key": "column" },
    { "section": "instances", "key": "evidence" },
    { "section": "instances", "key": "refresh" } ] },
  { "id": "shares", "stops": [
    { "section": "shares", "key": "pending" },
    { "section": "shares", "key": "approve" },
    { "section": "shares", "key": "decline" },
    { "section": "shares", "key": "retire" } ] },
  { "id": "disables", "stops": [
    { "section": "disables", "key": "when" },
    { "section": "disables", "key": "issue" },
    { "section": "disables", "key": "outcome" },
    { "section": "disables", "key": "reinstate" } ] },
  { "id": "releases", "stops": [
    { "section": "releases", "key": "cut" },
    { "section": "releases", "key": "offer" },
    { "section": "releases", "key": "verify" },
    { "section": "releases", "key": "holds" } ] },
  { "id": "backups", "stops": [
    { "section": "backups", "key": "record" },
    { "section": "backups", "key": "verify" },
    { "section": "backups", "key": "failure" } ] },
  { "id": "pack", "stops": [
    { "section": "pack", "key": "open" },
    { "section": "pack", "key": "check" },
    { "section": "pack", "key": "outside" },
    { "section": "pack", "key": "golive" } ] },
  { "id": "admins", "stops": [
    { "section": "admins", "key": "list" },
    { "section": "admins", "key": "create" },
    { "section": "admins", "key": "revoke" } ] },
  { "id": "text", "stops": [
    { "section": "text", "key": "lines" },
    { "section": "text", "key": "edit" },
    { "section": "text", "key": "placeholders" },
    { "section": "text", "key": "reset" } ] },
];

async function renderTutorials(el) {
  el.innerHTML = `<h1>${esc(t("tutorials.heading"))}</h1><p class="muted">${esc(t("tutorials.intro"))}</p>`;
  for (const tut of TUTORIALS) {
    const card = document.createElement("div");
    card.className = "panel";
    card.innerHTML = `<h2>${esc(t(`tut.${tut.id}.title`))}</h2>
      <p>${esc(t(`tut.${tut.id}.summary`))}</p>
      <div class="row"><span class="muted small">${esc(t("tutorials.steps", { n: tut.stops.length }))}</span>
      <button type="button" class="primary" data-start="${esc(tut.id)}">${esc(t("tutorials.start"))}</button></div>`;
    el.appendChild(card);
  }
  el.querySelectorAll("[data-start]").forEach((b) => b.addEventListener("click", () => {
    const tut = TUTORIALS.find((x) => x.id === b.dataset.start);
    if (!tut) return;
    state.tutorial = { id: tut.id, step: 0 };
    state.section = tut.stops[0].section;
    renderShell();
  }));
}

/* The walk's card, set above the section the current stop is about. */
function attachWalk(content) {
  const walk = state.tutorial;
  if (!walk) return;
  const tut = TUTORIALS.find((x) => x.id === walk.id);
  if (!tut) { state.tutorial = null; return; }
  const stop = tut.stops[walk.step];
  const last = walk.step === tut.stops.length - 1;
  const card = document.createElement("div");
  card.className = "panel tut-walk";
  card.innerHTML = `<div class="row"><strong>${esc(t(`tut.${tut.id}.title`))}</strong><span class="muted small">${esc(t("tutorials.position", { n: walk.step + 1, total: tut.stops.length }))}</span></div>
    <h2>${esc(t(`tut.${tut.id}.${stop.key}.heading`))}</h2>
    <p>${esc(t(`tut.${tut.id}.${stop.key}.body`))}</p>
    <div class="row">
      <button type="button" data-walk="back" ${walk.step === 0 ? "disabled" : ""}>${esc(t("tutorials.back"))}</button>
      <button type="button" class="primary" data-walk="next">${esc(t(last ? "tutorials.done" : "tutorials.next"))}</button>
      <button type="button" class="quiet" data-walk="end">${esc(t("tutorials.end"))}</button>
    </div>`;
  content.prepend(card);
  card.querySelectorAll("[data-walk]").forEach((b) => b.addEventListener("click", () => {
    const act = b.dataset.walk;
    if (act === "end" || (act === "next" && last)) { state.tutorial = null; renderShell(); return; }
    walk.step += act === "next" ? 1 : -1;
    const next = tut.stops[walk.step];
    if (next.section !== state.section) { state.section = next.section; renderShell(); }
    else attachWalkRefresh(content);
  }));
}
/* Moving within one section: redraw only the card, not the section under it. */
function attachWalkRefresh(content) {
  const old = content.querySelector(".tut-walk");
  if (old) old.remove();
  attachWalk(content);
}

const SECTIONS = [
  { id: "instances", labelKey: "nav.instances", render: renderInstances },
  { id: "tutorials", labelKey: "nav.tutorials", render: renderTutorials },
  { id: "shares", labelKey: "nav.shares", render: renderShares },
  { id: "disables", labelKey: "nav.disables", render: renderDisables },
  { id: "releases", labelKey: "nav.releases", render: renderReleases },
  { id: "backups", labelKey: "nav.backups", render: renderBackups },
  { id: "pack", labelKey: "nav.pack", render: renderPack },
  { id: "audit", labelKey: "nav.audit", render: renderAudit },
  { id: "admins", labelKey: "nav.admins", render: renderAdmins },
  { id: "text", labelKey: "nav.text", render: renderText },
];

async function renderShell() {
  show("shell");
  const nav = $("sidenav");
  nav.innerHTML = "";
  for (const s of SECTIONS) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = t(s.labelKey);
    if (s.id === state.section) b.setAttribute("aria-current", "page");
    b.addEventListener("click", () => { state.section = s.id; state.tutorial = null; renderShell(); });
    nav.appendChild(b);
  }
  const section = SECTIONS.find((s) => s.id === state.section) || SECTIONS[0];
  const content = $("content");
  content.innerHTML = "";
  try { await section.render(content); }
  catch (e) { content.innerHTML = `<h1>${esc(t(section.labelKey))}</h1><p class="error" role="alert">${esc(e.message)}</p>`; }
  attachWalk(content);
}

/* ---------- entry ---------- */

$("signin-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  $("signin-error").hidden = true;
  try {
    const { admin } = await api("console.signin", { email: $("signin-email").value, password: $("signin-password").value });
    state.admin = admin;
    if (admin.mustChange) { show("password-view"); } else { renderShell(); }
  } catch (e) {
    $("signin-error").textContent = e.message;
    $("signin-error").hidden = false;
  }
});

$("signin-passkey").addEventListener("click", async () => {
  $("signin-error").hidden = true;
  const email = $("signin-email").value.trim();
  if (!email) { $("signin-email").focus(); return; }
  try {
    const opts = await api("console.passkey.signinOptions", { email });
    const cred = await ceremonyWith(opts.publicKey, "get");
    if (!cred) return;   /* cancelled: the form stands as it was */
    const { admin } = await api("console.passkey.signinFinish", { credential: cred });
    state.admin = admin;
    if (admin.mustChange) { show("password-view"); } else { renderShell(); }
  } catch (e) {
    $("signin-error").textContent = e.message;
    $("signin-error").hidden = false;
  }
});

$("password-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  $("pw-error").hidden = true;
  try {
    await api("console.password", { current: $("pw-current").value, next: $("pw-next").value });
    state.admin = null;
    $("signin-password").value = "";
    show("signin-view");
  } catch (e) {
    $("pw-error").textContent = e.message;
    $("pw-error").hidden = false;
  }
});

$("signout").addEventListener("click", async () => {
  try { await api("console.signout"); } catch { /* already out */ }
  state.admin = null;
  state.tutorial = null;
  show("signin-view");
});

applyStaticTexts();

(async () => {
  try {
    const { admin } = await api("console.me");
    state.admin = admin;
    if (admin.mustChange) show("password-view"); else renderShell();
  } catch { show("signin-view"); }
})();
