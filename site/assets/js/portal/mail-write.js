/* Write an Email (#/write): an email written from scratch and sent to an audience the site
 * already addresses (the owner, 23 November 2026). Sending a new email sends it once, as
 * written — it saves nothing. "Keep as a Template" is its own press: the email joins the
 * templates in Website & Email › Email Templates, the one place template wording is
 * written (the combine, 3 December 2026); a saved template is picked here and sent again —
 * its wording is edited in the editor, never here. The send goes through the same
 * preview-and-hold pop-up as the other group sends (mail-preview.js), so sending is a
 * deliberate press and Sending mode can hold it. The server checks the chosen audience's
 * own send permission (netlify/lib/mail/custom.mjs). */

import { call } from "../lib/api.js";
import { h, t, md, page, section, notice, showError, field } from "./ui.js";
import { mailTabs, WRITE_CAPS } from "./mail-tabs.js";
import { mailEveryone } from "./application-import.js";

const AUDIENCE_LABEL = { supporters: "ops.write.audienceSupporters", coordinators: "ops.write.audienceCoordinators", applicants: "ops.write.audienceApplicants" };

// What the last send did, said once on the screen it reloads.
let said = null;

async function renderWrite(ctx) {
  const data = await call("mail.custom.data");
  const note = said; said = null;
  const out = h("div", { "aria-live": "polite" });
  const batch = crypto.randomUUID();

  const audienceSel = h("select", { id: "mw-audience" },
    (data.audiences || []).map((a) => h("option", { value: a.id }, `${t(AUDIENCE_LABEL[a.id])} (${a.count})`)));

  // New email.
  const nameIn = h("input", { id: "mw-name", type: "text", maxlength: 80, autocomplete: "off" });
  const subjectIn = h("input", { id: "mw-subject", type: "text", maxlength: 160, autocomplete: "off" });
  const headingIn = h("input", { id: "mw-heading", type: "text", maxlength: 300, autocomplete: "off" });
  const bodyIn = h("textarea", { id: "mw-body", rows: 10, maxlength: 20000 });
  const buttonIn = h("input", { id: "mw-button", type: "text", maxlength: 80, autocomplete: "off" });
  const linkSel = h("select", { id: "mw-link" },
    h("option", { value: "portal" }, t("ops.write.linkPortal")),
    h("option", { value: "site" }, t("ops.write.linkSite")),
    h("option", { value: "url" }, t("ops.write.linkUrl")));
  const urlIn = h("input", { id: "mw-url", type: "url", placeholder: "https://", autocomplete: "off" });
  const urlField = field("mw-url", t("ops.write.buttonUrl"), urlIn);
  urlField.hidden = true;
  linkSel.addEventListener("change", () => { urlField.hidden = linkSel.value !== "url"; });
  const newForm = h("div", {},
    field("mw-name", t("ops.write.name"), nameIn),
    field("mw-subject", t("ops.write.subject"), subjectIn),
    field("mw-heading", t("ops.write.emailHeading"), headingIn),
    field("mw-body", t("ops.write.body"), bodyIn, t("ops.write.bodyHelp")),
    field("mw-button", t("ops.write.buttonLabel"), buttonIn),
    field("mw-link", t("ops.write.buttonLink"), linkSel),
    urlField);

  // Saved template.
  const templateSel = h("select", { id: "mw-template" },
    (data.templates || []).map((x) => h("option", { value: x.key }, x.subject ? `${x.label} — ${x.subject}` : x.label)));
  const savedForm = h("div", {},
    h("p", { class: "help" }, t("ops.write.savedIntro", { content: t("portal.nav.content"), tab: t("editor.tab.email") })),
    (data.templates || []).length ? field("mw-template", t("ops.write.template"), templateSel)
      : h("p", { class: "help" }, t("ops.write.noTemplates")));

  const saveBtn = h("button", { type: "button", class: "btn btn-secondary" }, t("ops.write.saveTemplate"));
  saveBtn.addEventListener("click", async () => {
    const audience = audienceSel.value;
    if (!audience) { showError(new Error(t("ops.write.none")), out); return; }
    const link = linkSel.value === "url" ? urlIn.value.trim() : linkSel.value;
    saveBtn.disabled = true;
    try {
      await call("mail.custom.saveTemplate", { audience, create: { name: nameIn.value, subject: subjectIn.value, heading: headingIn.value,
        body: bodyIn.value, buttonLabel: buttonIn.value, buttonLink: link } });
      said = t("ops.write.savedTemplate", { content: t("portal.nav.content"), tab: t("editor.tab.email") });
      ctx.navigate(`/write?r=${Date.now()}`);
    } catch (e) { showError(e, out); saveBtn.disabled = false; }
  });

  let mode = "new";
  const newBtn = h("button", { type: "button", class: "btn btn-primary" }, t("ops.write.newHeading"));
  const savedBtn = h("button", { type: "button", class: "btn btn-secondary" }, t("ops.write.savedHeading"));
  const setMode = (m) => {
    mode = m;
    newBtn.className = `btn ${m === "new" ? "btn-primary" : "btn-secondary"}`;
    savedBtn.className = `btn ${m === "saved" ? "btn-primary" : "btn-secondary"}`;
    newForm.hidden = m !== "new";
    savedForm.hidden = m !== "saved";
    saveBtn.hidden = m !== "new";
  };
  newBtn.addEventListener("click", () => setMode("new"));
  savedBtn.addEventListener("click", () => setMode("saved"));
  setMode("new");

  const sendBtn = h("button", { type: "button", class: "btn btn-primary" }, t("ops.write.send"));
  sendBtn.addEventListener("click", () => {
    const audience = audienceSel.value;
    if (!audience) { showError(new Error(t("ops.write.none")), out); return; }
    let payload;
    if (mode === "new") {
      const link = linkSel.value === "url" ? urlIn.value.trim() : linkSel.value;
      payload = { audience, batch, create: { name: nameIn.value, subject: subjectIn.value, heading: headingIn.value,
        body: bodyIn.value, buttonLabel: buttonIn.value, buttonLink: link } };
    } else {
      if (!templateSel.value) { showError(new Error(t("ops.write.noTemplates")), out); return; }
      payload = { audience, batch, templateKey: templateSel.value };
    }
    mailEveryone(sendBtn, "mail.custom.send", payload, { title: () => t("ops.write.heading"), intro: () => t("ops.write.intro", { content: t("portal.nav.content"), tab: t("editor.tab.email") }),
      typeHelp: () => md("ops.write.typeHelp") }, out, (msg) => { said = msg; ctx.navigate(`/write?r=${Date.now()}`); });
  });

  const intro = h("p", { class: "help" }, t("ops.write.intro", { content: t("portal.nav.content"), tab: t("editor.tab.email") }));
  const formCard = (data.audiences || []).length
    ? section(t("ops.write.heading"),
        intro,
        h("div", { class: "btn-row" }, newBtn, savedBtn),
        newForm, savedForm,
        field("mw-audience", t("ops.write.audience"), audienceSel),
        h("div", { class: "btn-row btn-row-end" }, sendBtn, saveBtn), out)
    : null;
  // The introduction stands inside the form card it introduces; with no audiences there is
  // no card, and it keeps its place above the line that says so (containers rest, 4 Dec 2026).
  page(t("ops.write.heading"), mailTabs(ctx, "write"),
    note ? notice(note) : null,
    formCard || intro,
    formCard || h("p", { class: "help" }, t("ops.write.none")));
}

export const routes = [{ pattern: /^\/write$/, render: renderWrite, caps: WRITE_CAPS }];
