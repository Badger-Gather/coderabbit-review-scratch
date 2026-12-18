/* The step-up passkey: the fresh proof a bulk email send asks for (netlify/lib/stepup.mjs).
 *
 * Modelled on Connect's fresh-proof pop-up: when the server refuses a bulk send because the
 * session is not fresh (the error body carries `reauthRequired`), the proof happens here, in
 * a pop-up, in place — no banner text, no separate button, nothing new on the page. The
 * sender proves it is them with their passkey, and the send is made again, once. Cancelling
 * the pop-up, or a proof that fails, leaves the send unmade and the server's refusal stands
 * as the caller's error.
 *
 * The passkeys are this portal's own, enrolled on Your Account (passkeySection below) and
 * used for nothing else — they never sign anyone in. A browser with no WebAuthn cannot
 * prove: the pop-up says to sign in again instead, because a new session is fresh.
 */

import { call } from "../lib/api.js";
import { h, t, openDialog, closeDialog, section, field, notice, showError, whenShort, announce } from "./ui.js";

/* WebAuthn's binary fields travel as base64url, in both directions (Connect's client). */
const pkB64 = (buf) => {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const pkUnb64 = (str) => {
  const s = String(str || "").replace(/-/g, "+").replace(/_/g, "/");
  const pad = s.length % 4 ? "=".repeat(4 - (s.length % 4)) : "";
  const bin = atob(s + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
};
export const pkSupported = () => !!(window.PublicKeyCredential && navigator.credentials
  && typeof navigator.credentials.get === "function" && typeof navigator.credentials.create === "function");

const credRefs = (list) => (list || []).map((c) => ({ type: "public-key", id: pkUnb64(c.id), transports: c.transports || [] }));

/* One proof ceremony: options from the server, the browser's own prompt, the answer back.
   Resolves when the server has stamped the session fresh; throws otherwise. */
async function runProve() {
  const r = await call("stepup.prove.options", {});
  const pk = r.publicKey;
  const cred = await navigator.credentials.get({ publicKey: {
    challenge: pkUnb64(pk.challenge), rpId: pk.rpId, timeout: pk.timeout,
    userVerification: pk.userVerification || "preferred", allowCredentials: credRefs(pk.allowCredentials),
  } });
  if (!cred) throw new Error("stepup.cancelled");
  await call("stepup.prove.finish", {
    challenge: pk.challenge, id: cred.id,
    response: {
      authenticatorData: pkB64(cred.response.authenticatorData),
      clientDataJSON: pkB64(cred.response.clientDataJSON),
      signature: pkB64(cred.response.signature),
      userHandle: cred.response.userHandle ? pkB64(cred.response.userHandle) : "",
    },
  });
}

/* One enrolment ceremony, under the name the person gave it (or "Passkey"). */
async function runRegister(label) {
  const r = await call("stepup.register.options", {});
  const pk = r.publicKey;
  const cred = await navigator.credentials.create({ publicKey: {
    challenge: pkUnb64(pk.challenge),
    rp: { id: pk.rp.id, name: pk.rp.name },
    user: { id: pkUnb64(pk.user.id), name: pk.user.name, displayName: pk.user.displayName },
    pubKeyCredParams: pk.pubKeyCredParams, timeout: pk.timeout, attestation: pk.attestation,
    authenticatorSelection: pk.authenticatorSelection, excludeCredentials: credRefs(pk.excludeCredentials),
  } });
  if (!cred) throw new Error("stepup.cancelled");
  await call("stepup.register.finish", {
    challenge: pk.challenge, label,
    response: {
      attestationObject: pkB64(cred.response.attestationObject),
      clientDataJSON: pkB64(cred.response.clientDataJSON),
      transports: typeof cred.response.getTransports === "function" ? cred.response.getTransports() : [],
    },
  });
}

/* The proof pop-up. Resolves true when the session is fresh (proved here, or already fresh);
   false when the person cancels, has no passkey, or the proof fails — the send is not made. */
export function proveItIsYou(opener = null) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (v) => { if (!settled) { settled = true; resolve(v); } };
    const body = h("div", { class: "dialog-body" });
    const titleEl = h("h2", { id: "stepup-title" }, t("portal.stepup.title"));
    const d = h("dialog", { "aria-labelledby": "stepup-title" },
      h("div", { class: "dialog-head" }, titleEl), body);
    document.body.appendChild(d);
    d.addEventListener("close", () => { d.remove(); done(false); });
    const finish = (v) => { done(v); closeDialog(d); };
    const cancelBtn = () => h("button", { type: "button", class: "btn btn-secondary" }, t("portal.cancel"));
    const draw = (...kids) => body.replaceChildren(...kids.filter(Boolean));
    /* Which scene is showing, so the content editor's redraw can draw it again with the new
     * words. While a proof is running the scene is left exactly as it is. */
    let scene = null;
    let proving = false;
    let errText = "";
    let errEl = null;
    let useBtn = null;
    let cancelNow = null;
    const drawScene = () => {
      if (scene === "unavailable") {
        const cancel = cancelBtn();
        cancel.addEventListener("click", () => finish(false));
        draw(h("p", {}, t("portal.stepup.unavailable")), h("div", { class: "btn-row btn-row-end" }, cancel));
        return;
      }
      if (scene === "none") {
        const go = h("button", { type: "button", class: "btn btn-primary" }, t("portal.stepup.toAccount"));
        go.addEventListener("click", () => { finish(false); location.hash = "#/account"; });
        const cancel = cancelBtn();
        cancel.addEventListener("click", () => finish(false));
        draw(h("p", {}, t("portal.stepup.none")), h("div", { class: "btn-row btn-row-end" }, cancel, go));
        return;
      }
      if (scene === "prove") {
        errEl = h("p", { class: "form-error", role: "alert", hidden: !errText });
        if (errText) errEl.textContent = errText;
        useBtn = h("button", { type: "button", class: "btn btn-primary" }, t("portal.stepup.use"));
        cancelNow = cancelBtn();
        cancelNow.addEventListener("click", () => finish(false));
        useBtn.addEventListener("click", async () => {
          proving = true;
          useBtn.disabled = true; cancelNow.disabled = true; errEl.hidden = true; errText = "";
          try { await runProve(); finish(true); }
          catch {
            proving = false;
            errText = t("portal.stepup.failed");
            errEl.hidden = false; errEl.textContent = errText;
            useBtn.disabled = false; cancelNow.disabled = false;
          }
        });
        draw(h("p", {}, t("portal.stepup.why")), errEl, h("div", { class: "btn-row btn-row-end" }, cancelNow, useBtn));
      }
    };
    /* The content editor redraws open dialogs after a publish (edit-layer.js). */
    d.redraw = () => {
      titleEl.textContent = t("portal.stepup.title");
      if (!scene || proving) return;
      drawScene();
    };

    (async () => {
      let status = null;
      try { status = await call("stepup.status", {}); } catch { /* drawn as no passkey below */ }
      if (settled) return;
      if (status && status.fresh) { finish(true); return; }
      if (!pkSupported()) { scene = "unavailable"; drawScene(); return; }
      if (!status || !status.passkeys.length) { scene = "none"; drawScene(); return; }
      scene = "prove";
      drawScene();
    })();

    openDialog(d, opener || undefined);
  });
}

/* A bulk send: the call, and — when the server asks for the proof — the pop-up and one
   retry. Every other refusal travels as it always did. */
export async function callBulkSend(action, payload = {}, opener = null) {
  try { return await call(action, payload); }
  catch (e) {
    if (!e || !e.body || e.body.reauthRequired !== true) throw e;
    const proved = await proveItIsYou(opener);
    if (!proved) throw e;
    return call(action, payload);
  }
}

/* Your Account's passkey card: the passkeys on the account, adding one, removing one.
   Adding and removing ask for a fresh session (the server refuses otherwise): a stale
   session with a passkey proves first, here. A stale session with none takes the sign-in
   round trip instead — enrolment is the one thing the proof cannot unlock without a
   passkey — and lands back on this card, the typed name kept, to finish the add. */
export async function passkeySection() {
  let status;
  try { status = await call("stepup.status", {}); }
  catch { return null; }
  const out = h("div", { "aria-live": "polite" });
  const list = h("div", {});
  const name = h("input", { type: "text", id: "passkey-name", maxlength: "60", autocomplete: "off" });
  /* Back from the sign-in round trip: the name typed before leaving is still here. */
  try {
    const kept = sessionStorage.getItem("spill.passkeyName");
    if (kept !== null) { name.value = kept; sessionStorage.removeItem("spill.passkeyName"); }
  } catch { /* no storage: the field starts empty, as it always did */ }
  const addBtn = h("button", { type: "button", class: "btn btn-primary" }, t("portal.account.passkeys.add"));

  const refresh = async () => { status = await call("stepup.status", {}); draw(); };
  /* The fresh proof when there is no passkey to prove with: the Verify Identity pop-up
     carries one button, which sends the browser through the sign-in round trip
     (/api/auth/login, the portal's own door) and back to this card with a fresh
     session. Nobody signs out; the name typed for the passkey is kept across the trip.
     Resolves when the pop-up is dismissed — a completed trip reloads the page, so it
     never resolves at all. */
  const signInFresh = (opener) => new Promise((resolve) => {
    let settled = false;
    const done = () => { if (!settled) { settled = true; resolve(); } };
    const body = h("div", { class: "dialog-body" });
    const titleEl = h("h2", { id: "stepup-title" }, t("portal.stepup.title"));
    const d = h("dialog", { "aria-labelledby": "stepup-title" },
      h("div", { class: "dialog-head" }, titleEl), body);
    document.body.appendChild(d);
    d.addEventListener("close", () => { d.remove(); done(); });
    const cancel = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.cancel"));
    cancel.addEventListener("click", () => closeDialog(d));
    const go = h("button", { type: "button", class: "btn btn-primary" }, t("portal.stepup.signin"));
    go.addEventListener("click", () => {
      try { sessionStorage.setItem("spill.passkeyName", name.value); } catch { /* no storage: the name is retyped on return */ }
      location.href = `/api/auth/login?next=${encodeURIComponent("/portal/#/account")}`;
    });
    const wordsP = h("p", {}, t("portal.stepup.freshSignin"));
    body.replaceChildren(
      wordsP,
      h("div", { class: "btn-row btn-row-end" }, cancel, go));
    /* The content editor redraws open dialogs after a publish (edit-layer.js). */
    d.redraw = () => {
      titleEl.textContent = t("portal.stepup.title");
      wordsP.textContent = t("portal.stepup.freshSignin");
      cancel.textContent = t("portal.cancel");
      go.textContent = t("portal.stepup.signin");
    };
    openDialog(d, opener || undefined);
  });
  /* Fresh enough to change passkeys: proving first when a passkey exists to prove
     with, the sign-in round trip when none does (the trip reloads this page, so it
     never answers true — the add it interrupted is pressed again on the card the
     trip returns to, which is fresh by then). */
  const ensureFresh = async (btn) => {
    if (status.fresh) return true;
    if (!status.passkeys.length) { await signInFresh(btn); return false; }
    const proved = await proveItIsYou(btn);
    if (proved) { try { await refresh(); } catch { /* the drawn state stands */ } }
    return proved;
  };
  /* Run a passkey change under a fresh session. When the server refuses the change
     as not fresh although the drawn status said fresh — the window closed between
     the two reads — read the status again, recover the same way, and run the change
     once more. Resolves false when the recovery was the sign-in round trip: the
     change it interrupted is pressed again on the fresh card the trip returns to. */
  const runFresh = async (btn, fn) => {
    if (!(await ensureFresh(btn))) return false;
    try { await fn(); return true; }
    catch (e) {
      if (!e || !e.body || !e.body.reauthRequired) throw e;
      try { status = await call("stepup.status", {}); } catch { /* the drawn status stands */ }
      if (!(await ensureFresh(btn))) return false;
      await fn();
      return true;
    }
  };

  function draw() {
    if (!status.passkeys.length) {
      list.replaceChildren(h("p", { class: "muted" }, t("portal.account.passkeys.none")));
      return;
    }
    list.replaceChildren(...status.passkeys.map((pk) => {
      const remove = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.account.passkeys.remove"));
      remove.addEventListener("click", async () => {
        remove.disabled = true;
        try {
          if (!(await runFresh(remove, () => call("stepup.remove", { credentialId: pk.id })))) { remove.disabled = false; return; }
          out.replaceChildren(notice(t("portal.account.passkeys.removedDone")));
          announce(t("portal.account.passkeys.removedDone"));
          await refresh();
        } catch (e) { showError(e, out); remove.disabled = false; }
      });
      return h("div", { class: "cluster" },
        h("span", {}, h("strong", { "data-data": "" }, pk.label)), " ",
        h("span", { class: "muted" }, t("portal.account.passkeys.added", { when: whenShort(pk.createdAt) })), " ",
        pk.lastUsedAt ? h("span", { class: "muted" }, t("portal.account.passkeys.lastUsed", { when: whenShort(pk.lastUsedAt) })) : null, " ",
        remove);
    }));
  }

  addBtn.addEventListener("click", async () => {
    addBtn.disabled = true;
    try {
      if (!(await runFresh(addBtn, () => runRegister(name.value.trim())))) return;
      name.value = "";
      out.replaceChildren(notice(t("portal.account.passkeys.addedDone")));
      announce(t("portal.account.passkeys.addedDone"));
      await refresh();
    } catch (e) {
      if (e && e.name === "NotAllowedError") { /* the browser's prompt was cancelled: nothing to say */ }
      else showError(e, out);
    } finally { addBtn.disabled = false; }
  });

  draw();
  return section(t("portal.account.passkeys.heading"),
    h("p", {}, t("portal.account.passkeys.body")),
    list,
    pkSupported()
      ? h("div", {}, field("passkey-name", t("portal.account.passkeys.nameLabel"), name, t("portal.account.passkeys.nameHelp")), h("div", { class: "btn-row" }, addBtn))
      : h("p", { class: "muted" }, t("portal.stepup.unavailable")),
    out);
}
