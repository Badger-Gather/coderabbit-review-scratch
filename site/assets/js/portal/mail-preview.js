/* See the email before it goes. Before an action that emails someone, the server runs it, renders what
 * it would send and rolls everything back (netlify/lib/mail/preview.mjs); this pop-up shows each email
 * exactly as it will arrive, who it goes to and when, with Send and Cancel. Resolves true for Send; the
 * caller then makes the real call. An action the server would refuse throws here, before anything is
 * shown, so the caller reports it as it would report the send itself. Addresses are never shown.
 *
 * With `hold`, a third button holds the emails in the mail queue instead (the owner, 11 October 2026: "an option to
 * send it to the mail queue to be held"): it resolves "hold", and the caller makes the real call with
 * withHold(go, payload), which asks the server to hold them (lib/router.mjs › holdMail). Held mail waits on
 * Held Mail (#/held) until someone releases it.
 *
 * Two more ways from the same pop-up (the owner, 12 November 2026):
 *   · EDIT TEMPLATE — shown only when the server says this person may edit templates (the
 *     content.edit capability that governs the template editor; the preview answer carries
 *     it). It stashes the pending send in session storage and opens the template editor for
 *     the email's template; the editor's return bar brings the person back, and
 *     resumeMailPreview() runs this pop-up again — the new preview if the edit was
 *     published, the original if the edit was given up on.
 *   · ONE-OFF — write unique wording for this send instead of the template's. The wording is
 *     stamped on the payload the caller sends with (the way previewHash is), previewed
 *     through the same server path before it can be sent, and can be stored under a name
 *     for future sends of the same email (mail.oneoffs.*, scoped to the template). */

import { call } from "../lib/api.js";
import { h, t, openDialog, closeDialog, emailFrame, whenShort, statusLabel, snapshotControls, controlsDirty, askDiscard } from "./ui.js";
import { kindLabel } from "./receipts.js";
import { callBulkSend } from "./stepup.js";
import { iconSvg } from "/shared/icons.mjs";
import { TEMPLATES, loadEmailData } from "../lib/staff-data.js";

const MAIL_RETURN_KEY = "spill.mailReturn";
const MAIL_RESUME_KEY = "spill.mailResume";

const LATER_MS = 60000;

const toText = (p) => {
  if (p.to.kind === "test" || (p.to.kind === "submitter" && p.isTest)) return t("portal.receipt.toTest");
  if (p.to.kind === "submitter") return t("portal.receipt.toSpiller");
  return p.to.name || "—";
};
const later = (p) => p.notBefore && new Date(p.notBefore).getTime() > Date.now() + LATER_MS;
// An email from the mail queue says what became of it; one still waiting, when it goes.
const goes = (p) => {
  if (p.status && !["queued", "held"].includes(p.status)) {
    return p.status === "sent" && p.sentAt ? t("portal.mailPreview.sentAt", { when: whenShort(p.sentAt) }) : statusLabel("outbound", p.status);
  }
  if (later(p)) return t("portal.mailPreview.later", { when: whenShort(p.notBefore) });
  return t(p.status === "queued" ? "portal.mailPreview.nextSend" : p.status === "held" ? "portal.mailPreview.whenReleased" : "portal.mailPreview.now");
};

// Links in the preview are placeholders: send any click to a new tab, which the sandbox then refuses.
const inert = (html) => (/<head[^>]*>/i.test(html) ? html.replace(/<head([^>]*)>/i, '<head$1><base target="_blank">') : `<base target="_blank">${html}`);

/* The real call's payload: held when the person chose Hold. */
export const withHold = (go, payload) => (go === "hold" ? { ...payload, hold: true } : payload);

/* What a send did, in words: sent, or held for review. */
export const sentOrHeld = (go, sent) => (go === "hold" ? t("portal.mailPreview.heldDone") : sent);

/* A one-off email to a whole group, hard to miss (the transition emails): its heading, who is still to have it, the
 * button, and `out` for what went wrong. */
export function sendCallout(id, heading, summary, button, out = null) {
  return h("section", { class: "send-callout", "aria-labelledby": id }, h("div", {}, h("h2", { id }, heading), h("p", {}, summary), out), button);
}

/* Each email with who it goes to, its subject, kind and time, one at a time with a picker when there are several. */
export function emailsView(list, { templates = false } = {}) {
  const view = h("div", { class: "mail-preview-view" });
  const show = (i) => {
    const p = list[i];
    const frame = emailFrame(inert(p.html), { title: templates ? t("portal.mailPreview.template") : t("portal.mailPreview.frame", { to: toText(p) }) });
    frame.style.height = "min(460px, 55vh)";
    view.replaceChildren(
      h("dl", { class: "mail-preview-meta" },
        templates ? null : [h("dt", {}, t("portal.mailPreview.to")), h("dd", { "data-data": "" }, toText(p))],
        h("dt", {}, t("portal.mailPreview.subject")), h("dd", { "data-data": "" }, p.subject),
        h("dt", {}, t("portal.mailPreview.kind")), h("dd", {}, kindLabel(p.kind)),
        templates ? null : [h("dt", {}, t("portal.mailPreview.when")), h("dd", {}, goes(p))],
        p.id ? [h("dt", {}, t("portal.receipt.idLabel")), h("dd", {}, h("code", {}, p.id))] : null),
      frame);
  };
  let pick = null;
  if (list.length > 1) {
    pick = h("select", { id: "mail-preview-pick" }, list.map((p, i) =>
      h("option", { value: String(i) }, t(templates ? "portal.mailPreview.templateOption" : later(p) ? "portal.mailPreview.optionLater" : "portal.mailPreview.option", { n: String(i + 1), to: toText(p), subject: p.subject, when: whenShort(p.notBefore) }))));
    pick.addEventListener("change", () => show(Number(pick.value)));
  }
  if (list.length) show(0);
  return [pick ? h("div", { class: "field" }, h("label", { for: pick.id }, t(templates ? "portal.mailPreview.template" : "portal.mailPreview.pick")), pick) : null, list.length ? view : null];
}

/* A dialog word may arrive as a function that reads the wording when called: the content
 * editor calls an open dialog's redraw after a publish, and a function re-reads the new words
 * while a plain string keeps the ones from when the dialog opened. */
const words = (v) => (typeof v === "function" ? v() : v);

export async function previewSend(action, payload, { btn = null, title, intro = "", sendLabel, danger = false, skipIfNone = false, hold = false } = {}) {
  const titleWords = title === undefined ? () => t("portal.mailPreview.title") : title;
  const sendWords = sendLabel === undefined ? () => t("portal.mailPreview.send") : sendLabel;
  if (btn) { btn.disabled = true; btn.setAttribute("aria-busy", "true"); }
  let r;
  try { r = await call(action, { ...payload, preview: true }); }
  finally { if (btn && btn.isConnected) { btn.disabled = false; btn.removeAttribute("aria-busy"); } }
  const list = r.previews || [];
  const total = Number(r.total) || list.length;
  // Even when nothing would be sent, the send that follows carries this preview's fingerprint
  // (WF-22): the server binds every previewed send to what its preview queued — an empty set
  // included — so no send travels unbound.
  if (!total && skipIfNone) { if (payload && typeof payload === "object" && r.previewHash) payload.previewHash = r.previewHash; return true; }
  // The Edit-template options name their templates from the definitions, which no longer
  // arrive at boot (26 November 2026): asked for here, only when they will be shown.
  if (r.canEditTemplate) await loadEmailData();

  return new Promise((resolve) => {
    const templatesInList = [...new Set(list.map((p) => p.template).filter(Boolean))];
    const form = h("form", { class: "dialog-body", method: "dialog" });
    const titleEl = h("h2", { id: "mail-preview-title" }, words(titleWords));
    const d = h("dialog", { class: "mail-preview", "aria-labelledby": "mail-preview-title" },
      h("div", { class: "dialog-head" }, titleEl), form);
    document.body.appendChild(d);
    // Approving sends the preview's fingerprint with the payload the caller sends next (directly or through withHold):
    // the server refuses if the emails changed since they were shown (mail/preview.mjs › approvalHash). A one-off
    // approval stamps its wording the same way, with the fingerprint of the one-off preview that was shown.
    let oneOffState = null;
    /* Which of the three views is showing, so the editor's redraw rebuilds that one. */
    let view = "template";
    let oneOffView = null;
    /* The discard guard: only the one-off composer holds words of the person's own. Each view
     * sets its own check — the composer compares its fields with what it opened with; a one-off
     * preview always holds wording a Cancel would throw away; the template view holds none. */
    let dirtyCheck = () => false;
    form.addEventListener("submit", (e) => {
      if (e.submitter && e.submitter.value === "no" && dirtyCheck()) {
        e.preventDefault();
        askDiscard().then((ok) => { if (ok) { d.returnValue = "no"; d.close(); } });
      }
    });
    d.addEventListener("cancel", (e) => {
      if (dirtyCheck()) { e.preventDefault(); askDiscard().then((ok) => { if (ok) { d.returnValue = "no"; d.close(); } }); }
    });
    d.addEventListener("close", () => {
      const v = d.returnValue; d.remove();
      if (v === "edit") { resolve(false); return; }
      if ((v === "yes" || v === "hold") && payload && typeof payload === "object") {
        if (oneOffState) { payload.oneOff = oneOffState.wording; if (oneOffState.previewHash) payload.previewHash = oneOffState.previewHash; }
        else if (r.previewHash) payload.previewHash = r.previewHash;
      }
      resolve(v === "yes" ? true : v === "hold" ? "hold" : false);
    });

    const sendRow = (extra = [], className = "") => h("div", { class: `btn-row${className ? ` ${className}` : ""}` },
      h("button", { type: "submit", value: "no", class: "btn btn-secondary", formnovalidate: true }, t("portal.cancel")),
      hold && total ? h("button", { type: "submit", value: "hold", class: "btn btn-secondary" }, t("portal.mailPreview.hold")) : null,
      ...extra,
      h("button", { type: "submit", value: "yes", class: `btn ${danger ? "btn-danger" : "btn-primary"} btn-push` }, words(sendWords)));
    // replaceChildren, unlike h(), stringifies arrays and nulls — flatten and drop the gaps.
    const setBody = (...kids) => form.replaceChildren(...kids.flat(9).filter((x) => x !== null && x !== undefined && x !== false));

    const showTemplate = () => {
      view = "template";
      oneOffState = null;
      dirtyCheck = () => false;
      const introNow = words(intro);
      // Read on every draw, not once when the dialog opened, so an editor redraw traces it too.
      const count = !total ? t("portal.mailPreview.none") : total === 1 ? t("portal.mailPreview.one") : t("portal.mailPreview.many", { n: String(total) });
      // The ways to change the email sit together under the preview as a compact row of round
      // icon buttons (the owner, 25 November 2026: "put these options into an icon, to make
      // them more compact"). Each icon stands for its email: the letter for the final response,
      // the person for the assignment notice (the icon set has no person-off glyph), the pencil
      // for a custom one-off; an email with no glyph of its own takes the letter. Every button
      // keeps its full name as its tooltip and accessible label, and the pointed-at or focused
      // option's name reads in the caption under the row, so no choice is ever a bare icon.
      // Pressing one does exactly what its wide button did before.
      const OPTION_ICONS = { final_response: "mail", assignment_cancelled: "user" };
      const options = [];
      if (r.canEditTemplate) for (const key of templatesInList) {
        const name = TEMPLATES[key] ? TEMPLATES[key].label : key;
        options.push({ icon: OPTION_ICONS[key] || "mail", name, label: `${t("portal.mailPreview.editTemplate")}: ${name}`,
          run: () => {
            // Stash the pending send and open this template in the editor; the editor's
            // return bar (portal/editor.js) brings the person back to a fresh preview.
            try {
              const { previewHash, oneOff, ...rest } = payload || {};
              // The stash is stored as JSON, so it holds the words as they read now, not the functions.
              sessionStorage.setItem(MAIL_RETURN_KEY, JSON.stringify({ action, payload: rest,
                opts: { title: words(titleWords), sendLabel: words(sendWords), danger, hold, skipIfNone }, returnHash: location.hash }));
            } catch { /* storage off: the edit still opens; the send is simply re-started */ }
            d.returnValue = "edit"; d.close();
            location.hash = `#/content?tab=email&template=${key}`;
          } });
      }
      if (total) options.push({ icon: "pencil", name: t("portal.mailPreview.oneoff.open"), label: t("portal.mailPreview.oneoff.open"), run: showComposer });
      let changeRow = null;
      if (options.length) {
        const caption = h("p", { class: "small muted mail-change-caption", "aria-live": "polite" }, options[0].name);
        const btns = options.map((o, i) => {
          const b = h("button", { type: "button", class: "icon-btn mail-change-opt", "aria-label": o.label, title: o.label, "aria-pressed": i === 0 ? "true" : "false" },
            h("span", { class: "i", "aria-hidden": "true", html: iconSvg(o.icon, { size: 22 }) }));
          const choose = () => { for (const x of btns) x.setAttribute("aria-pressed", "false"); b.setAttribute("aria-pressed", "true"); caption.textContent = o.name; };
          b.addEventListener("mouseenter", choose);
          b.addEventListener("focus", choose);
          b.addEventListener("click", () => { choose(); o.run(); });
          return b;
        });
        changeRow = h("div", { class: "mail-change" }, h("div", { class: "btn-row" }, ...btns), caption);
      }
      // The pop-up's bottom row carries the change options on the left and the send
      // actions on the right (the owner, 25 November 2026).
      const bottomRow = changeRow
        ? h("div", { class: "mail-send-footer" }, changeRow, sendRow([], "mail-send-actions"))
        : sendRow();
      setBody(
        introNow ? (typeof introNow === "string" ? h("p", {}, introNow) : introNow) : null,
        h("p", { class: total ? "" : "muted" }, count),
        list.length < total ? h("p", { class: "small muted" }, t("portal.mailPreview.more", { shown: String(list.length), n: String(total) })) : null,
        emailsView(list),
        list.length ? h("p", { class: "small muted" }, t("portal.mailPreview.links")) : null,
        hold && total ? h("p", { class: "small muted" }, t("portal.mailPreview.holdHelp")) : null,
        bottomRow);
    };

    const showComposer = (keep = null) => {
      view = "composer";
      const template = templatesInList[0];
      const subject = h("input", { type: "text", id: "oneoff-subject", maxlength: "300", value: list[0] ? list[0].subject : "" });
      const bodyText = h("textarea", { id: "oneoff-body", rows: "10" });
      const err = h("p", { class: "form-error", role: "alert", hidden: true });
      const storedSel = h("select", { id: "oneoff-stored" }, h("option", { value: "" }, t("portal.mailPreview.oneoff.blank")));
      const delBtn = h("button", { type: "button", class: "btn btn-secondary", hidden: true }, t("portal.mailPreview.oneoff.delete"));
      const saveCheck = h("input", { type: "checkbox", id: "oneoff-save" });
      const saveName = h("input", { type: "text", id: "oneoff-save-name", maxlength: "80", disabled: true });
      const overCheck = h("input", { type: "checkbox", id: "oneoff-save-over" });
      const overRow = h("label", { class: "check", hidden: true }, overCheck, " ", t("portal.mailPreview.oneoff.saveOver"));
      let stored = [];
      const loadStored = async () => {
        if (!template) { storedSel.disabled = true; return; }
        try {
          stored = (await call("mail.oneoffs.list", { template })).oneoffs || [];
          storedSel.replaceChildren(h("option", { value: "" }, t("portal.mailPreview.oneoff.blank")),
            ...stored.map((o) => h("option", { value: o.id }, o.name)));
        } catch { storedSel.disabled = true; }
      };
      storedSel.addEventListener("change", () => {
        const picked = stored.find((o) => o.id === storedSel.value) || null;
        delBtn.hidden = !picked; overRow.hidden = !picked;
        if (picked) { subject.value = picked.subject; bodyText.value = picked.body; }
      });
      delBtn.addEventListener("click", async () => {
        const picked = stored.find((o) => o.id === storedSel.value); if (!picked) return;
        delBtn.disabled = true;
        try { await call("mail.oneoffs.delete", { id: picked.id }); storedSel.value = ""; delBtn.hidden = true; overRow.hidden = true; await loadStored(); }
        catch (e) { err.hidden = false; err.textContent = e.message || String(e); }
        finally { delBtn.disabled = false; }
      });
      saveCheck.addEventListener("change", () => { saveName.disabled = !saveCheck.checked; });
      const previewBtn = h("button", { type: "button", class: "btn btn-primary btn-push" }, t("portal.mailPreview.oneoff.preview"));
      previewBtn.addEventListener("click", async () => {
        const wording = { subject: subject.value.trim(), body: bodyText.value.trim() };
        if (!wording.subject || !wording.body) { err.hidden = false; err.textContent = t("portal.mailPreview.oneoff.needWords"); return; }
        if (saveCheck.checked) {
          const name = saveName.value.trim();
          if (!name) { err.hidden = false; err.textContent = t("portal.mailPreview.oneoff.needWords"); saveName.focus(); return; }
          wording.saveAs = name;
        } else if (overRow.hidden === false && overCheck.checked && storedSel.value) wording.storedId = storedSel.value;
        err.hidden = true; previewBtn.disabled = true; previewBtn.setAttribute("aria-busy", "true");
        try {
          const r2 = await call(action, { ...payload, preview: true, oneOff: wording });
          showOneOffPreview(wording, r2);
        } catch (e) { err.hidden = false; err.textContent = e.message || String(e); }
        finally { previewBtn.disabled = false; previewBtn.removeAttribute("aria-busy"); }
      });
      const backBtn = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.mailPreview.oneoff.back"));
      backBtn.addEventListener("click", showTemplate);
      setBody(
        h("h3", {}, t("portal.mailPreview.oneoff.title")),
        h("p", { class: "small muted" }, t("portal.mailPreview.oneoff.help")),
        h("div", { class: "cluster oneoff-stored-row" }, h("div", { class: "field" }, h("label", { for: "oneoff-stored" }, t("portal.mailPreview.oneoff.stored")), storedSel), " ", delBtn),
        h("div", { class: "field" }, h("label", { for: "oneoff-subject" }, t("portal.mailPreview.subject")), subject),
        h("div", { class: "field" }, h("label", { for: "oneoff-body" }, t("portal.mailPreview.oneoff.body")), bodyText),
        h("label", { class: "check" }, saveCheck, " ", t("portal.mailPreview.oneoff.save")),
        h("div", { class: "field" }, h("label", { for: "oneoff-save-name" }, t("portal.mailPreview.oneoff.saveName")), saveName),
        overRow, err,
        h("div", { class: "btn-row" },
          h("button", { type: "submit", value: "no", class: "btn btn-secondary", formnovalidate: true }, t("portal.cancel")), backBtn, previewBtn));
      // An editor redraw rebuilds this view: what was typed, and the stored one-off picked,
      // are put back the way they were.
      if (keep) {
        if (keep.subject !== undefined) subject.value = keep.subject;
        if (keep.body !== undefined) bodyText.value = keep.body;
        if (keep.save !== undefined) saveCheck.checked = keep.save;
        if (keep.saveName !== undefined) saveName.value = keep.saveName;
        saveName.disabled = !saveCheck.checked;
      }
      const loaded = loadStored();
      if (keep && keep.stored) loaded.then(() => {
        storedSel.value = keep.stored;
        const picked = stored.find((o) => o.id === storedSel.value);
        delBtn.hidden = !picked; overRow.hidden = !picked;
      });
      // The guard's baseline is the composer as it opened, stored one-off restored included.
      loaded.then(() => { const snap = snapshotControls(form); dirtyCheck = () => controlsDirty(snap); });
    };

    const showOneOffPreview = (wording, r2) => {
      view = "oneoff";
      dirtyCheck = () => true;   // the composed wording is held here; a Cancel throws it away
      oneOffView = { wording, r2 };
      const list2 = r2.previews || [];
      oneOffState = { wording, previewHash: r2.previewHash };
      const keepBtn = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.mailPreview.oneoff.keep"));
      keepBtn.addEventListener("click", () => showComposer());
      const backBtn2 = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.mailPreview.oneoff.back"));
      backBtn2.addEventListener("click", showTemplate);
      setBody(
        h("p", {}, t("portal.mailPreview.oneoff.note")),
        emailsView(list2),
        list2.length ? h("p", { class: "small muted" }, t("portal.mailPreview.links")) : null,
        sendRow([keepBtn, backBtn2]));
    };

    showTemplate();
    /* The content editor redraws open dialogs after a publish (edit-layer.js): the view being
     * shown is built again with the new words. The template view keeps the email picked in
     * the list, the composer keeps what was typed, and a one-off preview is drawn again from
     * the preview it already holds. The frame's contents belong to the template and are edited
     * through the template, never here. */
    d.redraw = () => {
      const tv = words(titleWords);
      if (typeof tv === "string") titleEl.textContent = tv;
      if (view === "template") {
        const pick = form.querySelector("#mail-preview-pick");
        const at = pick ? pick.value : null;
        showTemplate();
        if (at !== null) { const np = form.querySelector("#mail-preview-pick"); if (np && np.value !== at) { np.value = at; np.dispatchEvent(new Event("change")); } }
      } else if (view === "composer") {
        const keep = {};
        const subjectEl = form.querySelector("#oneoff-subject"); if (subjectEl) keep.subject = subjectEl.value;
        const bodyEl = form.querySelector("#oneoff-body"); if (bodyEl) keep.body = bodyEl.value;
        const saveEl = form.querySelector("#oneoff-save"); if (saveEl) keep.save = saveEl.checked;
        const nameEl = form.querySelector("#oneoff-save-name"); if (nameEl) keep.saveName = nameEl.value;
        const storedEl = form.querySelector("#oneoff-stored"); if (storedEl) keep.stored = storedEl.value;
        showComposer(keep);
      } else if (view === "oneoff" && oneOffView) showOneOffPreview(oneOffView.wording, oneOffView.r2);
    };
    openDialog(d, btn || undefined);
  });
}

/* The return from an Edit-template trip (portal/editor.js › the return bar sets the resume
 * flag and navigates back): run the stashed send's pop-up again — the new preview when the
 * edit was published, the original when it was given up on — and, on Send, make the real
 * call the way the caller would have. Resolves true when there was a send to resume. */
export async function resumeMailPreview() {
  let stash = null;
  try {
    if (sessionStorage.getItem(MAIL_RESUME_KEY) !== "1") return false;
    sessionStorage.removeItem(MAIL_RESUME_KEY);
    stash = JSON.parse(sessionStorage.getItem(MAIL_RETURN_KEY) || "null");
    sessionStorage.removeItem(MAIL_RETURN_KEY);
  } catch { return false; }
  if (!stash || !stash.action) return false;
  const go = await previewSend(stash.action, stash.payload || {}, stash.opts || {});
  if (!go) return true;
  await callBulkSend(stash.action, withHold(go, stash.payload || {}));
  return true;
}

/* Emails already queued or held, drawn as they arrive, each with its own ID: Held Mail's Look at Them and an email ID
 * clicked on Held Mail or the mail queue. `r` is the server's { previews }; `picked`, how many were asked for (the
 * server draws up to 25). */
export function showEmails(r, opener, { title, picked = 0 } = {}) {
  const list = r.previews || [];
  const close = h("button", { type: "button", class: "icon-btn", "aria-label": t("portal.close"), html: iconSvg("close", { size: 22 }) });
  const titleEl = h("h2", { id: "mail-view-title" }, words(title));
  const bodyBox = h("div", { class: "dialog-body" });
  const d = h("dialog", { class: "mail-preview", "aria-labelledby": "mail-view-title" },
    h("div", { class: "dialog-head" }, titleEl, close),
    bodyBox);
  const draw = () => {
    const pick = bodyBox.querySelector("#mail-preview-pick");
    const at = pick ? pick.value : null;
    // replaceChildren, unlike h(), stringifies arrays and nulls — flatten and drop the gaps.
    bodyBox.replaceChildren(...[
      picked > list.length ? h("p", { class: "small muted" }, t("portal.mailPreview.more", { shown: String(list.length), n: String(picked) })) : null,
      emailsView(list),
      h("p", { class: "small muted" }, t("portal.held.viewLinks"))].flat(9).filter((x) => x !== null && x !== undefined && x !== false));
    if (at !== null) { const np = bodyBox.querySelector("#mail-preview-pick"); if (np && np.value !== at) { np.value = at; np.dispatchEvent(new Event("change")); } }
  };
  draw();
  /* The content editor redraws open dialogs after a publish (edit-layer.js): the title and
   * the lines around the frame are drawn again with the new words, and the email picked in
   * the list stays picked. */
  d.redraw = () => {
    const tv = words(title);
    if (typeof tv === "string") titleEl.textContent = tv;
    close.setAttribute("aria-label", t("portal.close"));
    draw();
  };
  close.addEventListener("click", () => closeDialog(d));
  d.addEventListener("close", () => d.remove());
  document.body.appendChild(d);
  openDialog(d, opener);
}
