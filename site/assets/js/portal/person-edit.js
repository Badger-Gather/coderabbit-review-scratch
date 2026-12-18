/* Correct or Override (⚙): one dialog, two homes — an application's page (applicants.js) and a membership
 * record's page (membership.js). Until 3 December 2026 the two were twins, each with fields the other could
 * not reach: the application's edits status and contact details, the record's edits practice and the Connect
 * account, and a fix landed in one could be forgotten in the other. Nicholas approved combining them
 * (combine audit, candidate 18): this module is the dialog; each page brings its own fields and its own
 * save action, and keeps its own permission gate on the buttons. Nobody is emailed by either save.
 *
 * A page's model:
 *   idPrefix     the field ids the page has always used ("ed" on an application, "ed-m" on a record)
 *   helpKey      the help line over the full dialog (each page keeps its own words)
 *   paired       true: attendance and session side by side (the record's layout). False: status and
 *                attendance side by side with the session under them (the application's layout)
 *   contact      null, or { name, pronouns, email, emailLinked, phone, status, statuses } — the
 *                application's details block, which a record does not carry
 *   attendance   { options, value }: the application's stored value (rsvp / attended / no_show), or the
 *                record's keep-first list — a record's attendance is evidence, not a stored value, so
 *                its dialog starts on "keep" and sends only what was picked
 *   sessions     sessionOptions() output; sessionId: the one selected ("" on a record)
 *   requirements [{ k, label, done }] in the order the page shows them; Training Override shows only
 *                the training row, and a row the page does not pass (practice on an application, whose
 *                action refuses it) cannot be reached
 *   buildChanges (values) => the changes for the page's own action, {} when nothing changed
 *   submit       (changes) => the page's own action call
 *   reload       the page's reload, run once the save lands */

import { h, t, notice, showError, field, openDialog, closeDialog, snapshotControls, controlsDirty, askDiscard } from "./ui.js";
import { sessionWhen } from "/shared/forms.mjs";
import { iconSvg } from "/shared/icons.mjs";

/* One session list, worded the same in both homes: name, when, and the place when there is one. */
export function sessionOptions(sessions) {
  return [["", t("applicants.edit.noSession")],
    ...sessions.map((x) => [x.id, `${x.name} · ${sessionWhen(x)}${x.location ? ` · ${x.location}` : ""}`])];
}

/* The two buttons at the top of the page: Training Override, labelled, and the ⚙ itself (the owner,
 * 11 October 2026: "Override should actually be a settings icon"). Training Override opens the same dialog
 * on its training fields only (the owner, 21 November 2026), so recording an informal training does not
 * mean finding the gear. */
export function overrideButtons({ gearClass, open }) {
  const training = h("button", { type: "button", class: "btn btn-secondary training-override-btn" }, t("applicants.edit.trainingOverride"));
  training.addEventListener("click", () => open(training, { trainingOnly: true }));
  const gear = h("button", { type: "button", class: `tool-btn ${gearClass}`, "aria-label": t("applicants.edit.heading"), "data-tip": t("applicants.edit.heading") },
    h("span", { class: "i", "aria-hidden": "true", html: iconSvg("gear", { size: 22, strokeWidth: 2 }) }));
  gear.addEventListener("click", () => open(gear, {}));
  return [training, gear];
}

/* The dialog shell both homes share, discard guard included: answers changed since the dialog opened
 * are asked about before it closes. */
export function openOverrideDialog(model, anchor, { trainingOnly = false } = {}) {
  const close = h("button", { type: "button", class: "icon-btn", "aria-label": t("portal.close"), html: iconSvg("close", { size: 22 }) });
  const d = h("dialog", { class: "applicant-edit-dialog", "aria-labelledby": "edit-title" },
    h("div", { class: "dialog-head" }, h("h2", { id: "edit-title" }, t(trainingOnly ? "applicants.edit.trainingOverride" : "applicants.edit.heading")), close),
    h("div", { class: "dialog-body edit-override" }, overrideSection(model, () => { closeDialog(d); model.reload(); }, { trainingOnly })));
  const openedWith = snapshotControls(d);
  const askFirst = async () => !controlsDirty(openedWith) || !!(await askDiscard());
  close.addEventListener("click", async () => { if (await askFirst()) closeDialog(d); });
  d.addEventListener("cancel", async (e) => { if (controlsDirty(openedWith)) { e.preventDefault(); if (await askDiscard()) closeDialog(d); } });
  d.addEventListener("close", () => d.remove());
  document.body.appendChild(d);
  openDialog(d, anchor);
}

/* The form itself: the details block (an application's only), then attendance and session, then every
 * requirement as keep / done / to do. It saves through the page's own action, with the page's own fields. */
export function overrideSection(model, onSaved, { trainingOnly = false } = {}) {
  const p = model.idPrefix;
  const out = h("div", { "aria-live": "polite" });
  const text = (id, value, max, attrs = {}) => { const el = h("input", { type: "text", id, maxlength: max, autocomplete: "off", ...attrs }); el.value = value || ""; return el; };
  const pick = (id, options, value) => h("select", { id }, options.map(([v, label]) => h("option", { value: v, selected: v === value }, label)));
  const c = trainingOnly ? null : model.contact;
  const name = c ? text(`${p}-name`, c.name, 120, { required: true }) : null;
  const pronouns = c ? text(`${p}-pronouns`, c.pronouns, 40) : null;
  const phone = c ? text(`${p}-phone`, c.phone, 30) : null;
  const email = c ? text(`${p}-email`, c.email, 254, { type: "email", disabled: !!c.emailLinked }) : null;
  const status = c ? pick(`${p}-status`, c.statuses.map((v) => [v, t(`applicants.edit.status.${v}`)]), c.status) : null;
  const attendance = pick(`${p}-attendance`, model.attendance.options, model.attendance.value);
  const session = pick(`${p}-session`, model.sessions, model.sessionId);
  const rows = model.requirements.filter((r) => !trainingOnly || r.k === "training");
  const reqs = rows.map((r) => {
    const sel = pick(`${p}-req-${r.k}`, [["", t("applicants.edit.req.keep", { now: t(r.done ? "portal.home.readiness.done" : "portal.home.readiness.todo") })],
      ["done", t("applicants.edit.req.done")], ["todo", t("applicants.edit.req.todo")]], "");
    return { k: r.k, sel, row: field(`${p}-req-${r.k}`, r.label, sel) };
  });
  const save = h("button", { type: "submit", class: "btn btn-primary" }, t("applicants.edit.save"));
  const attendanceField = field(`${p}-attendance`, t("applicants.edit.attendanceLabel"), attendance);
  const sessionField = field(`${p}-session`, t("applicants.col.session"), session, t("applicants.edit.sessionHelp"));
  const parts = [];
  if (c) {
    parts.push(h("div", { class: "grid-2" }, field(`${p}-name`, t("applicants.field.name"), name, "", { required: true }), field(`${p}-pronouns`, t("applicants.field.pronouns"), pronouns)),
      h("div", { class: "grid-2" }, field(`${p}-email`, t("applicants.field.email"), email, c.emailLinked ? t("applicants.edit.emailLinked") : ""), field(`${p}-phone`, t("applicants.field.phone"), phone)));
  }
  if (model.paired) parts.push(h("div", { class: "grid-2" }, attendanceField, sessionField));
  else if (c) parts.push(h("div", { class: "grid-2" }, field(`${p}-status`, t("applicants.edit.statusLabel"), status), attendanceField), sessionField);
  else parts.push(attendanceField, sessionField);
  if (reqs.length) parts.push(h("fieldset", { class: "edit-reqs" }, h("legend", {}, t("applicants.edit.reqsLegend")), h("div", { class: "grid-2" }, reqs.map((x) => x.row))));
  parts.push(h("div", { class: "btn-row btn-row-end" }, save), out);
  const form = h("form", { class: "stack", novalidate: true }, ...parts);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const values = {
      name: name ? name.value : undefined,
      pronouns: pronouns ? pronouns.value : undefined,
      email: email ? email.value : undefined,
      phone: phone ? phone.value : undefined,
      status: status ? status.value : undefined,
      attendance: attendance.value,
      sessionId: session.value,
      requirements: {},
    };
    for (const x of reqs) values.requirements[x.k] = x.sel.value;
    const changes = model.buildChanges(values);
    if (!Object.keys(changes).length) { out.replaceChildren(h("p", { class: "alert alert-info", role: "status" }, t("applicants.edit.nothing"))); return; }
    save.disabled = true;
    try {
      await model.submit(changes);
      out.replaceChildren(notice(t("applicants.edit.saved")));
      setTimeout(onSaved, 700);
    } catch (err) { save.disabled = false; showError(err, out); }
  });
  return trainingOnly ? h("div", { class: "stack" }, form)
    : h("div", { class: "stack" }, h("p", { class: "help" }, t(model.helpKey)), form);
}
