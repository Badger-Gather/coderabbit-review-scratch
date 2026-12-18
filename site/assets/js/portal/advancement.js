/* Leadership Opportunities (Your Account) and the leadership application itself. Everything the applicant
 * sees comes from the position's published template version — the form definition the server hands over
 * (advancement.opportunities / advancement.application), never from wording fixed here. Stage words come
 * from the template too, through the server's stage presentation. The application is stepped like the public
 * application (site/assets/js/apply.js): one section at a time, autosaved to the server draft as it is
 * written, reviewed whole before it is sent. */

import { call } from "../lib/api.js";
import { h, openDialog, closeDialog } from "../lib/dom.js";
import { createForm } from "../lib/form-render.js";
import { formSheet, formSteps, stepHeading, sheetBody, sheetFoot, doneSheet, reveal } from "../lib/form-flow.js";
import { errorPopup } from "../lib/error-popup.js";
import { errorText, errorTextRef } from "../lib/content.js";
import { t, page, section, notice, showError, errorBox, whenBrief, whenShort, md, table, stackable, listBar } from "./ui.js";
import { toHtml } from "/shared/markup.mjs";
import { answerText } from "/shared/forms.mjs";
import { formatDay } from "/shared/time.mjs";
import { LEADERSHIP_STAGES } from "/shared/leadership-templates.mjs";

const WITHDRAWABLE = ["submitted", "under_review", "recommended", "returned"];

/* ---------------- Your Account: the opportunities section ---------------- */

export async function leadershipSection() {
  let data;
  try { data = await call("advancement.opportunities"); }
  catch { return null; } // the section never breaks Your Account
  if (!data || !data.positions.length) return null;
  const cards = data.positions.map((view) => positionCard(view, data.person));
  return section(t("portal.advancement.heading"),
    h("div", { class: "adv-positions" }, ...cards));
}

/* The Associate Director position asks for a Coordinator (the lifecycle's
 * confirmed_coordinator condition, which reads holding one of the coordinator roles the
 * way the rest of SPILL counts it): a viewer who misses it gets the card greyed out and
 * the owner's own eligibility line, set 22 November 2026. A viewer who already holds
 * the role — or the role above it — is never greyed out and never sees that line:
 * their standing is shown instead (the owner, 6 December 2026). */
const coordinatorMissing = (view) => {
  const c = (view.eligibility.conditions || []).find((x) => x.key === "confirmed_coordinator");
  return !!(c && !c.met);
};

/* The Associate Director card names the people who currently hold the role —
 * usually one person, sometimes more (the owner, 6 December 2026). The line
 * stands for every viewer, a holder included; the Coordinator card names nobody. */
const heldByText = (view) => (view.position === "associate_director" && view.holders && view.holders.length)
  ? t("portal.advancement.heldBy", { names: view.holders.join(", ") })
  : null;
const heldByLine = (view) => {
  const text = heldByText(view);
  return text ? h("p", { class: "muted" }, text) : null;
};

function positionCard(view, person) {
  const card = h("div", { class: "adv-position" });
  const draw = (v) => {
    view = v;
    card.classList.toggle("is-ineligible",
      view.position === "associate_director" && coordinatorMissing(view) && !view.application
        && !view.holdsRole && !view.holdsAbove);
    card.replaceChildren(...cardNodes(view, person, draw));
  };
  draw(view);
  return card;
}

function cardNodes(view, person, draw) {
  const app = view.application;
  const tpl = view.template;
  /* Holding this role, or the one above it: no interest or start control is offered,
   * and the person's standing is shown where an eligibility line would otherwise go. */
  const holds = !!(view.holdsRole || view.holdsAbove);
  const out = h("div", { "aria-live": "polite" });
  /* The card follows the Today task cards' shape (work-ui.js › taskCard): the text in a
   * main column and the actions in their own column beside it, so the buttons add no
   * row of their own underneath (the owner, 6 December 2026: "Too many lines of text,
   * compact it"). */
  const main = h("div", { class: "adv-main" },
    h("h3", {}, tpl.title),
    tpl.description ? h("div", { class: "adv-desc", "data-data": "", html: toHtml(tpl.description) }) : null);

  /* Every fact the card carries stands together in ONE status line, the task cards'
   * .task-meta pattern: the cycle, whether applications are open, who holds the role,
   * where the viewer's own application or interest stands, and their standing or what
   * eligibility is missing — the same facts, in the same order and under the same
   * conditions the stacked lines carried them, joined as one line that wraps as a
   * line. The standing / eligibility fact keeps its ink inside the line (.adv-standing),
   * so it reads at the weight it carried as a line of its own. */
  const facts = [];
  if (tpl.cycle) facts.push(tpl.cycle);
  if (!view.open) facts.push(t("portal.advancement.closed"));
  else if (view.window && view.window.mode === "window") {
    if (view.window.opens) facts.push(t("portal.advancement.opens", { date: formatDay(view.window.opens) }));
    if (view.window.closes) facts.push(t("portal.advancement.closes", { date: formatDay(view.window.closes) }));
  }
  const heldBy = heldByText(view);
  if (heldBy) facts.push(heldBy);
  if (app && view.stage) {
    facts.push(h("span", {}, h("strong", {}, view.stage.label), view.stage.message ? h("span", {}, " — " + view.stage.message) : null));
    if (app.submittedAt) facts.push(t("portal.advancement.sentOn", { date: whenShort(app.submittedAt) }));
  } else if (view.interest) {
    facts.push(t("portal.advancement.interestSince", { date: whenShort(view.interest.expressedAt) }));
  }
  if (holds && !app) {
    facts.push(h("span", { class: "adv-standing" }, t(view.holdsRole
      ? "portal.advancement.alreadyHolds" : "portal.advancement.holdsAbove")));
  } else if (!view.eligibility.eligible && !app) {
    if (view.position === "associate_director" && coordinatorMissing(view) && view.eligibility.missing.length === 1) {
      facts.push(h("span", { class: "adv-standing" }, t("portal.advancement.onlyCoordinators")));
    } else {
      facts.push(h("span", { class: "adv-standing" }, t("portal.advancement.notEligible", { missing: view.eligibility.missing.join(", ") })));
    }
  }
  if (app && app.status === "draft" && !view.interest) {
    facts.push(t("portal.advancement.draftKept"));
  }
  if (facts.length) {
    main.append(h("p", { class: "adv-status" },
      ...facts.flatMap((el, i) => (i ? [" · ", el] : [el]))));
  }
  /* The appointee's own onboarding checklist (stream 5): the requirements standing on
   * their appointment and which are done — nothing internal travels with it. */
  if (view.onboarding && view.onboarding.requirements && view.onboarding.requirements.length) {
    const list = h("ul", {});
    for (const r of view.onboarding.requirements) list.append(h("li", {}, (r.completedAt ? "✓ " : "○ ") + r.label));
    main.append(h("p", { class: "adv-onboard-head" }, h("strong", {}, t("portal.advancement.onboarding.heading"))), list);
  }
  main.append(out);

  const row = h("div", { class: "adv-actions" });
  const locked = !!app && !["draft", "returned"].includes(app.status);
  /* Interest is a pill button in the portal's primary treatment — the same button the
   * application page's interest-first screen uses for this action — standing pressed
   * while interest stands (the owner, 4 December 2026). A person who already holds the
   * role the position appoints to — or the role above it — is offered no interest
   * control at all: there is nothing for them to express interest in, and the server
   * refuses it the same way.
   * Interest can be recorded while applications are closed (the owner, 22 November
   * 2026): the button is held back only by eligibility, never by the position being
   * closed. The application itself still cannot be started until the position opens. */
  if (!holds) {
    const interestBtn = h("button", { type: "button", class: "btn btn-primary adv-interest",
      "aria-pressed": String(!!view.interest),
      disabled: locked || (!view.interest && !view.eligibility.eligible) || undefined },
      t("portal.advancement.interested"));
    interestBtn.addEventListener("click", async () => {
      interestBtn.disabled = true;
      try {
        const r = await call("advancement.interest", { position: view.position, on: !view.interest });
        draw(r.view);
      } catch (e) { showError(e, out); interestBtn.disabled = false; }
    });
    row.append(interestBtn);
  }
  /* No Start button while the position is closed: interest recorded early waits for the
   * opening (the Today prompt and the email arrive then). A draft already started keeps
   * its Continue — the server still hands it back after the window closes. A role-holder
   * gets no Start either: their own application, if one exists, is the only way in. */
  if (app || (view.interest && view.open && !holds)) {
    const label = !app ? t("portal.advancement.start")
      : (app.status === "draft" || app.status === "returned") ? t("portal.advancement.continue")
      : t("portal.advancement.view");
    row.append(h("a", { class: "btn btn-primary", href: `#/advancement/apply/${view.position}` }, label));
  }
  if (app && WITHDRAWABLE.includes(app.status)) {
    const b = h("button", { type: "button", class: "btn btn-quiet" }, t("portal.advancement.withdraw"));
    b.addEventListener("click", () => withdrawDialog(b, app.id, async () => {
      try { const r = await call("advancement.application", { position: view.position }); draw(r.view); }
      catch { draw({ ...view, application: { ...app, status: "withdrawn" }, stage: null, interest: null }); }
    }));
    row.append(b);
  }
  return [main, row];
}

/* ---------------- withdrawal (shared by the card and the application page) ---------------- */

function withdrawDialog(opener, applicationId, onDone) {
  const out = h("div", { "aria-live": "polite" });
  const confirm = h("button", { type: "button", class: "btn btn-danger" }, t("portal.advancement.withdraw.confirm"));
  const cancel = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.advancement.withdraw.cancel"));
  const close = h("button", { type: "button", class: "icon-btn", "aria-label": t("portal.close") }, "×");
  const d = h("dialog", { class: "adv-dialog", "aria-labelledby": "adv-withdraw-title" },
    h("div", { class: "dialog-head" }, h("h2", { id: "adv-withdraw-title" }, t("portal.advancement.withdraw.heading")), close),
    h("div", { class: "dialog-body" },
      h("div", { html: md("portal.advancement.withdraw.body") }),
      out,
      h("div", { class: "btn-row btn-row-end" }, cancel, confirm)));
  close.addEventListener("click", () => closeDialog(d));
  cancel.addEventListener("click", () => closeDialog(d));
  d.addEventListener("close", () => d.remove());
  confirm.addEventListener("click", async () => {
    confirm.disabled = true;
    try {
      const r = await call("advancement.withdraw", { applicationId, confirm: true });
      closeDialog(d);
      onDone(r);
    } catch (e) { confirm.disabled = false; showError(e, out); }
  });
  document.body.appendChild(d);
  openDialog(d, opener);
}

/* ---------------- the application page ---------------- */

/* The application page sits in the public application's own measure (base.css > --w-max, the
 * width /apply/ centres on): one centred panel with a real boundary, not the portal's full
 * width (design-distinctiveness audit candidate 5, 4 December 2026). Every state of the page -
 * record interest first, the stepped form, the sent application read back - is drawn inside it. */
const applyColumn = (...nodes) => h("div", { class: "adv-apply" }, ...nodes);

async function renderApply(c, [position]) {
  const back = h("p", {}, h("a", { href: "#/account" }, t("portal.advancement.back")));
  let data;
  try { data = await call("advancement.application", { position }); }
  catch (e) { const a = h("div", { class: "alert" }); showError(e, a); return page(t("portal.advancement.pageTitle"), applyColumn(back, a)); }
  const { view } = data;
  const app = view.application;
  if (app && !["draft", "returned"].includes(app.status)) return sentView(c, position, data, back);
  if (!app && !view.interest) return interestFirst(c, position, data, back);
  return flow(c, position, data, back);
}

function interestFirst(c, position, data, back) {
  const { view, person } = data;
  const tpl = view.template;
  const body = [h("div", { html: md("portal.advancement.needInterest", { section: t("portal.advancement.heading"), account: t("portal.account.page") }) })];
  if (tpl.description) body.push(h("div", { "data-data": "", html: toHtml(tpl.description) }));
  const heldByPage = heldByLine(view);
  if (heldByPage) body.push(heldByPage);
  let foot = null;
  if (!view.open) body.push(h("p", {}, t("portal.advancement.closed")));
  else if (view.holdsRole) body.push(h("p", {}, t("portal.advancement.alreadyHolds")));
  else if (view.holdsAbove) body.push(h("p", {}, t("portal.advancement.holdsAbove")));
  else if (!view.eligibility.eligible) body.push(h("p", {}, t("portal.advancement.notEligible", { missing: view.eligibility.missing.join(", ") })));
  else {
    const out = h("div", { "aria-live": "polite" });
    const b = h("button", { type: "button", class: "btn btn-primary" }, t("portal.advancement.interested"));
    b.addEventListener("click", async () => {
      b.disabled = true;
      try {
        await call("advancement.interest", { position, on: true });
        const fresh = await call("advancement.application", { position });
        return flow(c, position, fresh, back);
      } catch (e) { b.disabled = false; showError(e, out); }
    });
    body.push(out);
    foot = sheetFoot(h("span", {}), b);
  }
  return page(tpl.title, applyColumn(back,
    formSheet({ title: tpl.title },
      sheetBody(...body),
      foot)));
}

function applyingAs(person) {
  return h("p", { class: "muted" }, t("portal.advancement.applyingAs", { name: person.name, email: person.email }));
}

/* The stepped form. Starts on a start sheet when no application exists yet; an existing draft or
 * returned application opens straight into its steps. */
function flow(c, position, data, back) {
  const person = data.person;
  let view = data.view;
  let appId = view.application ? view.application.id : null;
  let form = data.form || null;
  let step = 0;
  let fm = null;
  let saveTimer = null, saving = false, saveQueued = false, sent = false;
  const saveStatus = h("p", { class: "help", "aria-live": "polite" });

  const buildForm = () => {
    fm = createForm(form.def, {
      answers: form.answers, files: view.files || [], idPrefix: `adv-${position}`,
      upload: async (q, file) => (await call("advancement.upload", { applicationId: appId, question: q.id, name: file.name, dataBase64: file.dataBase64 })).file,
      onChange: scheduleSave,
    });
  };
  function scheduleSave() {
    if (!appId || !fm || sent) return;
    saveStatus.textContent = t("portal.advancement.saving");
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 700);
  }
  async function saveNow() {
    if (!appId || !fm || sent) return;
    if (saving) { saveQueued = true; return; }
    saving = true;
    try {
      const r = await call("advancement.save", { applicationId: appId, answers: fm.values() });
      saveStatus.textContent = t("portal.advancement.savedAt", { time: whenShort(r.savedAt) });
    } catch (e) { saveStatus.textContent = ""; if (!sent) errorPopup(errorTextRef(e)); }
    finally { saving = false; if (saveQueued) { saveQueued = false; saveNow(); } }
  }

  const startSheet = () => {
    const errors = h("div", { class: "step-errors", "aria-live": "polite" });
    const begin = h("button", { type: "button", class: "btn btn-primary" }, t("portal.advancement.begin"));
    begin.addEventListener("click", async () => {
      begin.disabled = true;
      try {
        const out = await call("advancement.start", { position });
        view = out.view; form = out.form; appId = view.application.id;
        buildForm();
        showStep();
      } catch (e) { begin.disabled = false; showError(e, errors); }
    });
    page(view.template.title,
      applyColumn(back,
        formSheet({ title: view.template.title, intro: form && form.def ? form.def.intro : view.template.description || "" },
          sheetBody(applyingAs(person), errors),
          sheetFoot(h("span", {}), begin))));
  };

  const showStep = () => {
    const s = fm.sections[step];
    const last = step === fm.sections.length - 1;
    const errors = h("div", { class: "step-errors", "aria-live": "polite" });
    const backBtn = step > 0 ? h("button", { type: "button", class: "btn btn-secondary" }, t("portal.advancement.backStep")) : h("span", {});
    if (step > 0) backBtn.addEventListener("click", () => { saveNow(); step -= 1; showStep(); });
    const nextBtn = h("button", { type: "button", class: "btn btn-primary" }, last ? t("portal.advancement.review.heading") : t("portal.advancement.next"));
    nextBtn.addEventListener("click", async () => {
      errors.replaceChildren();
      const failed = await fm.settled();
      if (failed.length) return problems(failed, errors);
      const bad = fm.check(s.questionIds);
      if (bad.length) return problems(bad, errors);
      fm.clearErrors();
      await saveNow();
      if (last) return showReview();
      step += 1;
      showStep();
    });
    const stageNote = view.application && view.application.status === "returned" && view.stage
      ? h("div", { class: "alert" }, view.stage.label + (view.stage.message ? " — " + view.stage.message : ""))
      : null;
    page(view.template.title,
      applyColumn(back,
        formSheet({ title: view.template.title },
          formSteps(fm.sections, step, { onPick: (i) => { saveNow(); step = i; showStep(); } }),
          sheetBody(stageNote, stepHeading(fm.sections, step, { id: "step-heading" }), errors, saveStatus, s.node),
          sheetFoot(backBtn, nextBtn))));
    reveal();
  };

  const answersList = (changeTo) => {
    const fileName = (id) => { const f = (fm ? fm.files() : view.files || []).find((x) => x.id === id); return f ? f.name : ""; };
    const out = [];
    form.def.sections.forEach((s, i) => {
      out.push(h("h3", {}, s.heading));
      const dl = h("dl", { class: "answers" });
      for (const q of s.questions) {
        const text = answerText(q, fm.values()[q.id], { fileLabel: fileName });
        dl.append(h("dt", {}, q.label), h("dd", {}, text || h("span", { class: "muted" }, t("portal.advancement.noAnswer"))));
      }
      out.push(dl);
      if (changeTo) {
        const b = h("button", { type: "button", class: "btn btn-secondary btn-sm" }, t("portal.advancement.review.change"));
        b.addEventListener("click", () => { step = i; showStep(); });
        out.push(h("p", {}, b));
      }
    });
    return out;
  };

  const showReview = () => {
    const errors = h("div", { class: "step-errors", "aria-live": "polite" });
    const backBtn = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.advancement.backStep"));
    backBtn.addEventListener("click", () => { step = fm.sections.length - 1; showStep(); });
    const sendBtn = h("button", { type: "button", class: "btn btn-primary" }, t("portal.advancement.send"));
    sendBtn.addEventListener("click", async () => {
      errors.replaceChildren();
      const failed = await fm.settled();
      if (failed.length) return problems(failed, errors);
      const all = fm.check();
      if (all.length) return backToErrors(all);
      sendBtn.disabled = true;
      sendBtn.textContent = t("portal.advancement.sending");
      try {
        await call("advancement.submit", { applicationId: appId, answers: fm.values() });
        sent = true;
        clearTimeout(saveTimer);
        showDone();
      } catch (err) {
        sendBtn.disabled = false;
        sendBtn.textContent = t("portal.advancement.send");
        if (err.code === "form.invalid" && err.body && Array.isArray(err.body.errors)) return backToErrors(err.body.errors);
        errorPopup(errorTextRef(err));
      }
    });
    page(view.template.title,
      applyColumn(back,
        formSheet({ title: view.template.title },
          formSteps(fm.sections, fm.sections.length),
          sheetBody(h("h2", { id: "step-heading", tabindex: "-1" }, t("portal.advancement.review.heading")),
            h("div", { html: md("portal.advancement.review.help") }),
            applyingAs(person), errors, ...answersList(true)),
          sheetFoot(backBtn, sendBtn))));
    reveal();
  };

  const showDone = () => {
    page(view.template.title,
      applyColumn(doneSheet({ heading: t("portal.advancement.sent.heading"), done: form.def.done },
        h("p", {}, h("a", { href: "#/account" }, t("portal.advancement.back"))),
        h("p", { class: "muted" }, t("portal.advancement.tracking", { section: t("portal.advancement.heading"), account: t("portal.account.page") })))));
  };

  function problems(failed, errors) {
    const shown = fm.showErrors(failed);
    const box = fm.errorSummary(shown);
    for (const a of [...box.querySelectorAll("a")]) a.replaceWith(document.createTextNode(a.textContent));
    if (errors) errors.replaceChildren();
    if (shown.length) fm.focusQuestion(shown[0].question);
    errorPopup([...box.childNodes]);
    return false;
  }
  /* Jump to the first step with a problem and show the problems there. */
  function backToErrors(list) {
    const first = Math.min(...list.map((e) => fm.sectionOf(e.question)).filter((i) => i >= 0));
    if (Number.isFinite(first) && first !== step && first < fm.sections.length) { step = first; showStep(); }
    const where = document.querySelector(".step-errors");
    return problems(list.filter((e) => fm.sections[step].questionIds.includes(e.question)), where);
  }

  if (!appId) return startSheet();
  buildForm();
  showStep();
}

/* A sent application, read back: the stage, when it was sent, the answers as sent, and withdrawal while
 * the application is still live. Review notes are never part of this payload. */
function sentView(c, position, data, back, flash = null) {
  const { view, person, form } = data;
  const app = view.application;
  const nodes = [flash, applyingAs(person)];
  if (view.stage) nodes.push(h("p", {}, h("strong", {}, view.stage.label), view.stage.message ? h("span", {}, " — " + view.stage.message) : null));
  if (app.submittedAt) nodes.push(h("p", { class: "muted" }, t("portal.advancement.sentOn", { date: whenShort(app.submittedAt) })));
  const fileName = (id) => { const f = (view.files || []).find((x) => x.id === id); return f ? f.name : ""; };
  for (const s of form.def.sections) {
    nodes.push(h("h3", {}, s.heading));
    const dl = h("dl", { class: "answers" });
    for (const q of s.questions) {
      const text = answerText(q, form.answers[q.id], { fileLabel: fileName });
      dl.append(h("dt", {}, q.label), h("dd", {}, text || h("span", { class: "muted" }, t("portal.advancement.noAnswer"))));
    }
    nodes.push(dl);
  }
  if (WITHDRAWABLE.includes(app.status)) {
    const out = h("div", { "aria-live": "polite" });
    const b = h("button", { type: "button", class: "btn btn-quiet" }, t("portal.advancement.withdraw"));
    b.addEventListener("click", () => withdrawDialog(b, app.id, async () => {
      try {
        const fresh = await call("advancement.application", { position });
        sentView(c, position, fresh, back, notice(t("portal.advancement.withdrawn")));
      } catch (e) { showError(e, out); }
    }));
    nodes.push(h("div", { class: "btn-row" }, b), out);
  }
  return page(view.template.title, applyColumn(back,
    formSheet({ title: view.template.title },
      sheetBody(...nodes))));
}

/* ---------------- the reviewers' side (stream 3) ----------------
 * Separate lists per position, the full application with the person's record beside it,
 * stage moves and internal notes, comparison, and Confirm Appointment & Promote. Stage
 * words on these screens are the server's, from each application's pinned template — the
 * same words the applicant sees. The built-in stage names below label only the filter and
 * the timeline, where a reviewer's shorthand is enough. */

const REVIEW_STATUSES = ["submitted", "under_review", "recommended", "approved", "declined", "returned", "withdrawn", "appointed"];
const stageName = (key) => (LEADERSHIP_STAGES.find((s) => s.key === key) || {}).label || key;
const dayText = (d) => { if (!d) return ""; try { return formatDay(String(d).slice(0, 10)); } catch { return String(d).slice(0, 10); } };

async function downloadApplicationFile(applicationId, file, out) {
  try {
    const r = await call("advancement.review.file", { applicationId, fileId: file.id });
    const bin = atob(r.file.dataBase64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([bytes], { type: r.file.mime }));
    const a = h("a", { href: url, download: r.file.name });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  } catch (e) { if (out) showError(e, out); else errorPopup(errorTextRef(e)); }
}

async function renderReviewHome(c) {
  // The two positions' lists are separate reads (one list per position, on the server); they load
  // side by side instead of one after the other (the speed fixes, 2 December 2026).
  const nodes = await Promise.all(["coordinator", "associate_director"].map((position) => reviewHomeCard(position)));
  return page(t("portal.advancement.review.title"), ...nodes);
}

/* One position's card on the review home. A list that will not load is never skipped in
 * silence: the card names the failure and offers Try Again, which loads that position again
 * and replaces the card — the treatment the applicants list and the Membership record give
 * their load failures (Nicholas, 25 November 2026). A list that loads, empty or not, keeps
 * the counts card exactly as before. */
async function reviewHomeCard(position) {
  let r;
  try { r = await call("advancement.review.list", { position }); }
  catch (e) {
    const card = section(t(`portal.advancement.review.position.${position}`));
    const retry = h("button", { type: "button", class: "btn btn-small btn-secondary" }, t("portal.retry"));
    retry.addEventListener("click", async () => {
      retry.disabled = true;
      card.replaceWith(await reviewHomeCard(position));
    });
    card.append(errorBox(e), h("p", {}, retry));
    return card;
  }
  const total = r.applications.length;
  const count = r.applications.filter((a) => ["submitted", "under_review", "recommended", "approved"].includes(a.status)).length;
  return section(t(`portal.advancement.review.position.${position}`),
    h("p", {}, t("portal.advancement.review.counts", { waiting: count, total })),
    h("p", {}, h("a", { class: "btn btn-primary", href: `#/advancement/review/${position}` }, t("portal.work.advancement.review.action"))));
}

async function renderReviewList(c, [position]) {
  let cycle = "", status = "";
  const picked = new Set();
  const compareBox = h("div", { class: "stack" });
  const draw = async () => {
    let data;
    try { data = await call("advancement.review.list", { position, cycle, status }); }
    catch (e) { const a = h("div", { class: "alert" }); showError(e, a); return page(t("portal.advancement.review.title"), a); }
    const cycleSel = h("select", { "aria-label": t("portal.advancement.review.cycle") },
      h("option", { value: "" }, t("portal.advancement.review.allCycles")),
      ...data.cycles.map((cy) => h("option", { value: cy, selected: cy === cycle || undefined }, cy)));
    cycleSel.addEventListener("change", () => { cycle = cycleSel.value; draw(); });
    const statusSel = h("select", { "aria-label": t("portal.advancement.review.status") },
      h("option", { value: "" }, t("portal.advancement.review.allStatuses")),
      ...REVIEW_STATUSES.map((s) => h("option", { value: s, selected: s === status || undefined }, stageName(s))));
    statusSel.addEventListener("change", () => { status = statusSel.value; draw(); });
    const compareBtn = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.advancement.review.compare"));
    compareBtn.addEventListener("click", async () => {
      compareBox.replaceChildren(h("p", { class: "muted" }, "…"));
      try {
        const cmp = await call("advancement.review.compare", { applicationIds: [...picked] });
        compareBox.replaceChildren(compareTable(cmp));
      } catch (e) { const a = h("div", { class: "alert" }); showError(e, a); compareBox.replaceChildren(a); }
    });
    /* The list follows the portal's review-queue pattern (the Leadership Review list, the
     * Applicants list): the shared table with labelled columns, the stage as a badge pill
     * carrying the server's own stage words, and stackable() so a phone stacks each row as a
     * labelled card. The two dates are distinct facts — Sent and Last moved — and the column
     * heads say so, in the registry's existing words for them; each date renders on one line,
     * in the same short form the Applicants list uses. */
    const stagePill = (a) => {
      const tone = { submitted: "accent", approved: "ok", active: "ok" }[a.stage] || "";
      return h("span", { class: tone ? `badge badge-${tone}` : "badge" }, a.stageLabel);
    };
    const tickCell = (a) => {
      const box = h("input", { type: "checkbox", checked: picked.has(a.id) || undefined, "aria-label": t("portal.advancement.review.compare") });
      box.addEventListener("change", () => { if (box.checked) picked.add(a.id); else picked.delete(a.id); compareBtn.disabled = picked.size < 2 || picked.size > 4; });
      return box;
    };
    const columns = [
      { label: "", cell: tickCell },
      { label: t("portal.advancement.review.applicant"), sort: (a) => a.person.name || a.person.email, cell: (a) => h("span", { class: "cluster" }, h("a", { href: `#/advancement/review/${position}/${a.id}` }, a.person.name || a.person.email), " ", a.person.isTest ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null) },
      { label: t("portal.advancement.review.status"), sort: (a) => a.stageLabel, cell: stagePill },
      { label: t("portal.advancement.review.applyingFor"), sort: (a) => (a.area ? a.area.join(", ") : ""), cell: (a) => (a.area ? a.area.join(", ") : "") },
      { label: t("portal.advancement.review.sent"), sort: (a) => a.submittedAt || "", cell: (a) => (a.submittedAt ? h("span", { class: "adv-date" }, whenBrief(a.submittedAt)) : "") },
      { label: t("portal.advancement.review.updated"), sort: (a) => a.updatedAt || "", cell: (a) => (a.updatedAt && a.updatedAt !== a.submittedAt ? h("span", { class: "adv-date" }, whenBrief(a.updatedAt)) : "") },
      /* Every row carries its way in as a blue button, not the name link alone (the owner,
       * 6 December 2026, the missing-buttons audit). The button opens the same application
       * the name opens; its word is Today's word for this exact work. */
      { label: t("portal.advancement.review.actions"), cell: (a) => h("a", { class: "btn btn-primary btn-small", href: `#/advancement/review/${position}/${a.id}` }, t("portal.work.advancement.review.action")) },
    ];
    /* Grouped by the role applied for, the way the Directory groups people by role: the
     * reviewer fills one role at a time, so each role's candidates stand together under a
     * heading carrying the role and its count, and Compare is picked from inside one role's
     * group. An application that named two roles sits under both names, counted once — the
     * same words its Applying for cell already carries. Inside a group the order is the
     * reviewer's: the stages that still owe them a decision first (Submitted, then Under
     * Review, then Recommended), then Returned (the applicant owes the next move, but the
     * application is stuck and worth spotting), then Approved (the appointment is still to
     * confirm), then the settled stages (Pending Activation, Active, Declined, Withdrawn);
     * within a stage, the longest-waiting application first — oldest Sent first. A list
     * where no application names a role (the Associate Director list) keeps a single
     * unheaded table in the same order. */
    const STAGE_ORDER = { submitted: 0, under_review: 1, recommended: 2, returned: 3, approved: 4, pending_activation: 5, active: 6, declined: 7, withdrawn: 8 };
    const reviewOrder = (a, b) => {
      const d = (STAGE_ORDER[a.stage] ?? 9) - (STAGE_ORDER[b.stage] ?? 9);
      if (d) return d;
      const sa = a.submittedAt || "9999", sb = b.submittedAt || "9999";
      if (sa !== sb) return sa < sb ? -1 : 1;
      return String(a.person.name || a.person.email).localeCompare(String(b.person.name || b.person.email));
    };
    const byRole = new Map();
    for (const a of data.applications) {
      const role = a.area && a.area.length ? a.area.join(", ") : null;
      if (!byRole.has(role)) byRole.set(role, []);
      byRole.get(role).push(a);
    }
    const roles = [...byRole.keys()].sort((x, y) => (x === null ? 1 : 0) - (y === null ? 1 : 0) || String(x || "").localeCompare(String(y || "")));
    const grouped = !(roles.length === 1 && roles[0] === null);
    const lists = [];
    for (const role of roles) {
      const rows = byRole.get(role).slice().sort(reviewOrder);
      const heading = role === null ? t("portal.advancement.review.groupNone", { count: rows.length }) : t("portal.advancement.review.group", { role, count: rows.length });
      const tableNode = stackable(table(columns, rows, { caption: grouped ? heading : t("portal.advancement.review.title") }));
      lists.push(grouped ? h("div", { class: "adv-group" }, h("h3", { class: "adv-group-head" }, heading), tableNode) : tableNode);
    }
    compareBtn.disabled = picked.size < 2 || picked.size > 4;
    /* The whole review block stands in one card — the portal's container for a working
     * surface (the containers sweep, f8fa615; the Bug Reports empty state, 44002ce): the
     * filters row, the tick-and-Compare line, the grouped lists or the empty line, and the
     * comparison the Compare press fills in. The block stood flat on the page background
     * (the owner, 4 December 2026). The breadcrumb stays above the card, where back links
     * sit in this portal (the leadPanel pages, 13943f4). Structure only: every word, key,
     * handler and the Compare count rule are exactly as they were. Inside the card the
     * filters and Compare ride the shared list bar (the Form Answers bar): one row at
     * one height, each select naming itself by its first option and carrying its name as
     * an aria-label, Compare at the end of the row (the owner, 3 December 2026 — the
     * leadership-filter combine, carried into the card at set 14 assembly). */
    return page(t(`portal.advancement.review.position.${position}`),
      h("p", {}, h("a", { href: "#/advancement/review" }, t("portal.advancement.review.title"))),
      h("section", { class: "card adv-review" },
        listBar({ filters: [[cycleSel, t("portal.advancement.review.cycle")], [statusSel, t("portal.advancement.review.status")]], end: [compareBtn] }),
        h("p", { class: "muted" }, t("portal.advancement.review.compare.pick")),
        ...(lists.length ? lists : [h("p", { class: "muted" }, t("portal.advancement.review.empty"))]),
        compareBox));
  };
  return draw();
}

/* The comparison table: one column per application, one row per question they were asked,
 * answers in the forms engine's own words. Nothing is scored or ranked — the order is the
 * order the applications were picked in. */
function compareTable(cmp) {
  const head = h("tr", {},
    h("th", {}, t("portal.advancement.review.compare.question")),
    ...cmp.applications.map((a) => h("th", {}, `${a.person.name || a.person.email} — ${a.stageLabel}`, a.person.isTest ? [" ", h("span", { class: "badge badge-accent" }, t("coord.test"))] : null)));
  const body = cmp.questions.map((q) => h("tr", {},
    h("th", {}, q.label),
    ...cmp.applications.map((a) => {
      const fileName = (id) => { const f = (a.files || []).find((x) => x.id === id); return f ? f.name : ""; };
      const text = answerText(q, a.answers[q.id], { fileLabel: fileName });
      return h("td", {}, text || h("span", { class: "muted" }, t("portal.advancement.noAnswer")));
    })));
  return h("div", {}, h("h3", {}, t("portal.advancement.review.compare.heading")),
    h("table", { class: "adv-compare" }, h("thead", {}, head), h("tbody", {}, ...body)));
}

async function renderReviewDetail(c, [position, id]) {
  const draw = async (flash = null) => {
    let d;
    try { d = await call("advancement.review.get", { applicationId: id }); }
    catch (e) { const a = h("div", { class: "alert" }); showError(e, a); return page(t("portal.advancement.review.title"), a); }
    const app = d.application;
    const nodes = [h("p", {}, h("a", { href: `#/advancement/review/${position}` }, t("portal.advancement.review.back"))), flash];
    nodes.push(h("p", {}, h("strong", {}, app.stageLabel), app.stageMessage ? h("span", {}, " — " + app.stageMessage) : null));
    if (app.cycle) nodes.push(h("p", { class: "muted" }, t("portal.advancement.cycle", { cycle: app.cycle })));
    if (app.submittedAt) nodes.push(h("p", { class: "muted" }, t("portal.advancement.review.sent") + ": " + whenShort(app.submittedAt)));
    if (app.decidedBy) nodes.push(h("p", { class: "muted" }, t("portal.advancement.review.decidedBy", { name: app.decidedBy })));

    /* stage moves + a note, in one panel */
    const out = h("div", { "aria-live": "polite" });
    if (d.moves && d.moves.length) {
      const note = h("textarea", { rows: 2, "aria-label": t("portal.advancement.review.move.note") });
      const buttons = d.moves.map((to) => {
        const b = h("button", { type: "button", class: to === "declined" ? "btn btn-danger" : "btn btn-secondary" },
          t(`portal.advancement.review.move.${to}`));
        b.addEventListener("click", async () => {
          b.disabled = true;
          try {
            await call("advancement.review.move", { applicationId: id, to, note: note.value });
            draw();
          } catch (e) { b.disabled = false; showError(e, out); }
        });
        return b;
      });
      nodes.push(section(t("portal.advancement.review.move.label"),
        h("label", {}, t("portal.advancement.review.move.note"), note),
        h("p", { class: "muted" }, t("portal.advancement.review.move.noteRequired")),
        h("div", { class: "btn-row" }, ...buttons), out));
    }
    if (app.status === "approved") {
      const b = h("button", { type: "button", class: "btn btn-primary" }, t("portal.advancement.confirm.button"));
      b.addEventListener("click", () => confirmDialog(b, d, () => draw(notice(t("portal.advancement.review.event.appointed")))));
      nodes.push(h("div", { class: "btn-row btn-row-end" }, b));
    }
    if (d.appointment) nodes.push(appointmentPanel(d, async () => {
      await call("advancement.sync.retry", { applicationId: id });
      draw();
    }));
    if (d.appointment && d.onboarding) nodes.push(onboardingPanel(d, draw));

    /* the answers, under their own questions */
    const fileName = (fid) => { const f = (d.files || []).find((x) => x.id === fid); return f ? f.name : ""; };
    const answerNodes = [h("h3", {}, t("portal.advancement.review.answers"))];
    for (const s of d.form.def.sections) {
      answerNodes.push(h("h4", {}, s.heading));
      const dl = h("dl", { class: "answers" });
      for (const q of s.questions) {
        const text = answerText(q, app.answers[q.id], { fileLabel: fileName });
        dl.append(h("dt", {}, q.label), h("dd", {}, text || h("span", { class: "muted" }, t("portal.advancement.noAnswer"))));
      }
      answerNodes.push(dl);
    }
    if (d.files && d.files.length) {
      answerNodes.push(h("h4", {}, t("portal.advancement.review.files")));
      const fout = h("div", { "aria-live": "polite" });
      for (const f of d.files) {
        const b = h("button", { type: "button", class: "btn btn-secondary btn-sm" }, t("portal.advancement.review.download"));
        b.addEventListener("click", () => downloadApplicationFile(id, f, fout));
        answerNodes.push(h("p", {}, `${f.name} `, b));
      }
      answerNodes.push(fout);
    }
    /* The application sits in its own container, the same way the person's record
     * does (the owner's direction, 22 November 2026): its heading names the section
     * and the questions, answers and uploads stand inside it. */
    nodes.push(section(t("portal.advancement.review.answers"), ...answerNodes.slice(1)));

    nodes.push(personPanel(d.person));
    nodes.push(timelinePanel(d.events));

    /* an internal note */
    const noteOut = h("div", { "aria-live": "polite" });
    const noteBox = h("textarea", { rows: 3, "aria-label": t("portal.advancement.review.note.label") });
    const addBtn = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.advancement.review.note.add"));
    addBtn.addEventListener("click", async () => {
      addBtn.disabled = true;
      try { await call("advancement.review.note", { applicationId: id, note: noteBox.value }); draw(); }
      catch (e) { addBtn.disabled = false; showError(e, noteOut); }
    });
    nodes.push(section(t("portal.advancement.review.note.label"),
      h("div", { html: md("portal.advancement.review.note.help") }), noteBox,
      h("div", { class: "btn-row" }, addBtn), noteOut));

    return page(d.person.name || d.form.def.title, ...nodes);
  };
  return draw();
}

function personPanel(p) {
  if (!p) return h("div", {});
  const dl = h("dl", { class: "answers" });
  const row = (k, v) => { if (v !== null && v !== undefined && v !== "") dl.append(h("dt", {}, k), h("dd", {}, v)); };
  row(t("portal.advancement.review.person.email"), p.email);
  row(t("portal.advancement.review.person.title"), p.title);
  row(t("portal.advancement.review.person.roles"), (p.roles || []).join(", "));
  if (p.supporter) row(t("portal.advancement.review.person.ssid"), p.supporter.ssid);
  if (p.year) row(t("portal.advancement.review.person.year"), `${p.year.annualStatus} · ${p.year.availability}`);
  row(t("portal.advancement.review.person.connect"), p.linked
    ? t("portal.advancement.review.person.linked") : t("portal.advancement.review.person.notLinked"));
  const nodes = [h("h3", {}, t("portal.advancement.review.person"), " ", p.isTest ? h("span", { class: "badge badge-accent" }, t("coord.test")) : null), dl];
  const reqs = (p.readiness && p.readiness.requirements || []).filter((r) => r.required);
  nodes.push(h("h4", {}, t("portal.advancement.review.person.readiness")),
    reqs.length
      ? h("ul", {}, ...reqs.map((r) => h("li", {}, `${r.done ? "✓" : "○"} ${r.kind}`)))
      : h("p", { class: "muted" }, t("portal.advancement.review.person.readinessComplete")));
  if (p.readiness && p.readiness.missing && p.readiness.missing.length) {
    nodes.push(h("p", {}, t("portal.advancement.review.person.readinessMissing", { missing: p.readiness.missing.join(", ") })));
  }
  if (p.confirmations && p.confirmations.length) {
    nodes.push(h("h4", {}, t("portal.advancement.review.person.confirmations")),
      h("ul", {}, ...p.confirmations.map((cf) => h("li", {}, `${cf.label} — ${cf.status}`))));
  }
  if (p.practice) nodes.push(h("p", {}, t("portal.advancement.review.person.practice", { n: p.practice.approved })));
  const hist = [];
  for (const i of (p.history && p.history.interest) || []) {
    hist.push(h("li", {}, `${t(`portal.advancement.review.position.${i.position}`)} — ${t("portal.advancement.review.history.interest", { date: whenShort(i.expressedAt) })}${i.endedAt ? " · " + whenShort(i.endedAt) : ""}`));
  }
  for (const a of (p.history && p.history.applications) || []) {
    hist.push(h("li", {}, `${t(`portal.advancement.review.position.${a.position}`)} — ${a.stageLabel}${a.cycle ? " · " + a.cycle : ""}`));
  }
  if (hist.length) nodes.push(h("h4", {}, t("portal.advancement.review.history")), h("ul", {}, ...hist));
  return section(t("portal.advancement.review.person"), ...nodes.slice(1));
}

function timelinePanel(events) {
  const label = (e) => {
    if (e.kind === "stage") return t("portal.advancement.review.event.stage", { stage: stageName(e.details && e.details.to) });
    const key = `portal.advancement.review.event.${e.kind}`;
    return t(key) === key ? e.kind : t(key);
  };
  const items = (events || []).map((e) => {
    const note = e.details && e.details.note ? h("div", {}, e.details.note) : null;
    return h("li", {}, h("span", { class: "muted" }, whenShort(e.at)), " — ", label(e),
      e.actor ? h("span", { class: "muted" }, " · " + e.actor) : null, note);
  });
  return section(t("portal.advancement.review.timeline"), items.length ? h("ul", {}, ...items) : h("p", { class: "muted" }, "—"));
}

function appointmentPanel(d, onRetry = null) {
  const a = d.appointment;
  const nodes = [h("p", {}, h("strong", {}, t("portal.advancement.appointment.heading")))];
  if (a.confirmedBy) nodes.push(h("p", { class: "muted" }, t("portal.advancement.appointment.confirmedBy", { name: a.confirmedBy })));
  if (a.effectiveDate) nodes.push(h("p", { class: "muted" }, t("portal.advancement.appointment.effective", { date: dayText(a.effectiveDate) })));
  if (a.authorityBody) nodes.push(h("p", { class: "muted" }, t("portal.advancement.appointment.authority", { body: a.authorityBody })));
  if (d.sync) {
    const s = d.sync;
    const line = s.sync_status === "failed" ? t("portal.advancement.sync.failed", { error: s.sync_last_error || "" })
      : t(`portal.advancement.sync.${s.sync_status}`);
    nodes.push(h("p", {}, h("strong", {}, t("portal.advancement.sync.heading")), " — ", line));
    /* A failed update can be sent again from here: the press queues it for the sync
     * worker (advancement.sync.retry, advancement.confirm on the server) — it does
     * not send from the page, and the line above keeps reading pending until the
     * worker has Connect's answer. */
    if (s.sync_status === "failed" && onRetry) {
      const out = h("div", { "aria-live": "polite" });
      const b = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.advancement.sync.retry"));
      b.addEventListener("click", async () => {
        b.disabled = true;
        try { await onRetry(); } catch (e) { b.disabled = false; showError(e, out); }
      });
      nodes.push(h("p", {}, b), out);
    }
  }
  return section(t("portal.advancement.appointment.heading"), ...nodes.slice(1));
}

/* The appointment's onboarding (stream 5): the requirements assigned to the appointee,
 * each with its state and — while it stands open — the button that records it done
 * (advancement.onboarding.complete; the server holds the gate), and where activation
 * stands: active, or what it is still waiting on. */
function onboardingPanel(d, draw) {
  const o = d.onboarding;
  const out = h("div", { "aria-live": "polite" });
  const nodes = [];
  const act = o.activation || {};
  if (act.activatedAt) nodes.push(h("p", {}, t("portal.advancement.appointment.active", { date: whenShort(act.activatedAt) })));
  else {
    if (act.notLanded && act.notLanded.length) nodes.push(h("p", { class: "muted" }, t("portal.advancement.appointment.waitingRole", { roles: act.notLanded.join(", ") })));
    if (act.notConfirmed && act.notConfirmed.length) nodes.push(h("p", { class: "muted" }, t("portal.advancement.appointment.waitingConfirm", { roles: act.notConfirmed.join(", ") })));
  }
  if (!o.requirements.length) {
    nodes.push(h("p", { class: "muted" }, t("portal.advancement.onboarding.notAssigned")));
  } else {
    const list = h("ul", {});
    for (const r of o.requirements) {
      if (r.completedAt) {
        list.append(h("li", {}, `✓ ${r.label} — `, h("span", { class: "muted" },
          t("portal.advancement.onboarding.doneBy", { name: r.completedBy || "", date: whenShort(r.completedAt) }))));
      } else {
        const b = h("button", { type: "button", class: "btn btn-secondary btn-sm" }, t("portal.advancement.onboarding.complete"));
        b.addEventListener("click", async () => {
          b.disabled = true;
          try {
            await call("advancement.onboarding.complete", { applicationId: d.application.id, requirement: r.key });
            draw();
          } catch (e) { b.disabled = false; showError(e, out); }
        });
        list.append(h("li", {}, `○ ${r.label} `, b));
      }
    }
    nodes.push(list);
  }
  nodes.push(out);
  return section(t("portal.advancement.onboarding.heading"), ...nodes);
}

/* Confirm Appointment & Promote: the whole record is on the screen behind this dialog —
 * who, which roles the appointment carries, when it takes effect, and the deciding body's
 * record when there is one. The revision the dialog read travels with the confirm, so a
 * record that moved underneath refuses as stale rather than confirming over the top. */
function confirmDialog(opener, d, onDone) {
  const app = d.application;
  const out = h("div", { "aria-live": "polite" });
  const roleBoxes = (d.confirmRoles || []).map((label) => {
    const box = h("input", { type: "checkbox", checked: true });
    return { label, box, node: h("label", { class: "check" }, box, h("span", {}, label)) };
  });
  const effective = h("input", { type: "date", value: new Date().toISOString().slice(0, 10) });
  const aBody = h("input", { type: "text" });
  const aDate = h("input", { type: "date" });
  const aRef = h("input", { type: "text" });
  const confirm = h("button", { type: "button", class: "btn btn-primary" }, t("portal.advancement.confirm.confirm"));
  const cancel = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.advancement.confirm.cancel"));
  const close = h("button", { type: "button", class: "icon-btn", "aria-label": t("portal.close") }, "×");
  const headingEl = h("h2", { id: "adv-confirm-title" }, t("portal.advancement.confirm.heading"));
  const bodyEl = h("div", { html: md("portal.advancement.confirm.body") });
  const rolesEl = h("h3", {}, t("portal.advancement.confirm.roles"));
  const effLabel = h("label", {}, t("portal.advancement.confirm.effective"), effective);
  const helpEl = h("div", { html: md("portal.advancement.confirm.authorityHelp") });
  const bodyLabel = h("label", {}, t("portal.advancement.confirm.authorityBody"), aBody);
  const dateLabel = h("label", {}, t("portal.advancement.confirm.authorityDate"), aDate);
  const refLabel = h("label", {}, t("portal.advancement.confirm.authorityRef"), aRef);
  const dlg = h("dialog", { class: "adv-dialog", "aria-labelledby": "adv-confirm-title" },
    h("div", { class: "dialog-head" }, headingEl, close),
    h("div", { class: "dialog-body" },
      h("p", {}, h("strong", {}, d.person.name || "")),
      bodyEl,
      rolesEl,
      ...roleBoxes.map((r) => r.node),
      effLabel,
      helpEl,
      bodyLabel,
      dateLabel,
      refLabel,
      out,
      h("div", { class: "btn-row btn-row-end" }, cancel, confirm)));
  close.addEventListener("click", () => closeDialog(dlg));
  cancel.addEventListener("click", () => closeDialog(dlg));
  dlg.addEventListener("close", () => dlg.remove());
  /* The content editor redraws open dialogs after a publish (edit-layer.js): the dialog's own
   * words are read again. Each label carries its words as a first text node beside the field
   * it names; the fields, the ticks, and the person's name are never touched. */
  dlg.redraw = () => {
    headingEl.textContent = t("portal.advancement.confirm.heading");
    bodyEl.innerHTML = md("portal.advancement.confirm.body");
    rolesEl.textContent = t("portal.advancement.confirm.roles");
    helpEl.innerHTML = md("portal.advancement.confirm.authorityHelp");
    for (const [label, key] of [[effLabel, "portal.advancement.confirm.effective"], [bodyLabel, "portal.advancement.confirm.authorityBody"], [dateLabel, "portal.advancement.confirm.authorityDate"], [refLabel, "portal.advancement.confirm.authorityRef"]]) {
      if (label.firstChild && label.firstChild.nodeType === 3) label.firstChild.nodeValue = t(key);
    }
    cancel.textContent = t("portal.advancement.confirm.cancel");
    if (!confirm.disabled) confirm.textContent = t("portal.advancement.confirm.confirm");
    close.setAttribute("aria-label", t("portal.close"));
  };
  confirm.addEventListener("click", async () => {
    confirm.disabled = true;
    try {
      await call("advancement.confirm", {
        applicationId: app.id,
        roles: roleBoxes.filter((r) => r.box.checked).map((r) => r.label),
        effectiveDate: effective.value,
        authorityBody: aBody.value, authorityDate: aDate.value, authorityRef: aRef.value,
        expectedUpdatedAt: app.updatedAt,
      });
      closeDialog(dlg);
      onDone();
    } catch (e) { confirm.disabled = false; showError(e, out); }
  });
  document.body.appendChild(dlg);
  openDialog(dlg, opener);
}

export const routes = [
  { pattern: /^\/advancement\/apply\/(coordinator|associate_director)$/, render: renderApply, caps: ["advancement.apply"] },
  { pattern: /^\/advancement\/review$/, render: renderReviewHome, caps: ["advancement.read"] },
  { pattern: /^\/advancement\/review\/(coordinator|associate_director)$/, render: renderReviewList, caps: ["advancement.read"] },
  { pattern: /^\/advancement\/review\/(coordinator|associate_director)\/([0-9a-f-]{36})$/, render: renderReviewDetail, caps: ["advancement.read"] },
];
