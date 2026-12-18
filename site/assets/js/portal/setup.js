/* Portal screen: First-Run Setup (#/setup) — a provisioned campus's setup
 * walkthrough (multi-campus Phase 3, W2; netlify/lib/setup.mjs). One step at
 * a time, in order, with the work done inside the step: the identity fields,
 * the safety texts, the mail route and test, the roster's add form and the
 * deadline windows are edited here, on the editors' own machinery, not
 * linked away. A step is done exactly as the server computes it — its
 * evidence standing and its confirmation recorded (setup.confirm refuses
 * until both are true); Next saves the step's edits first, then confirms.
 * Leaving and returning resumes at the first step not done; the progress
 * list above revisits any step without undoing anything. The last screen
 * is the go-live review: every step's state, the checks, and Open.
 * The page exists on every instance, but on one that predates the wizard
 * (Badger SPILL) it only says setup does not apply, and the nav link is
 * never drawn there. */

import { call } from "../lib/api.js";
import { busy } from "../lib/dom.js";
import { h, t, md, page, section, notice, showError, confirmDialog, field, announce } from "./ui.js";
import { DraftSession, problemsPanel } from "./editor/common.js";
import { fieldLabel, clone } from "./editor/common.js";
import { controlFor } from "./editor/site.js";
import { FIELD_BY_KEY, loadEditorData } from "../lib/staff-data.js";
import { TOKENS, resolveTokens, contrastProblems } from "/shared/theme.mjs";
import { CONFIDENTIALITY } from "/shared/confidentiality.mjs";
import { AI_POLICY } from "/shared/ai-policy.mjs";

export const routes = [{ pattern: /^\/setup$/, render: renderSetup, caps: ["roles.confirm", "settings.program"] }];

const STEP_ORDER = ["identity", "safety", "mail", "signin", "people", "content"];
const REVIEW = "open";
const ALL_VIEWS = [...STEP_ORDER, REVIEW];
const IDENTITY_KEYS = ["home.brand", "home.brandImage", "portal.brandImage", "home.cow"];
const SAFETY_KEYS = ["home.crisis.body", "panel.privacy.sections", "panel.terms.sections", "panel.accessibility.statement"];
const SAFETY_LABELS = {
  "home.crisis.body": "portal.setup.safety.key.crisis",
  "panel.privacy.sections": "portal.setup.safety.key.privacy",
  "panel.terms.sections": "portal.setup.safety.key.terms",
  "panel.accessibility.statement": "portal.setup.safety.key.accessibility",
};
const POLICY_FIELDS = [
  ["decision_hours", 1, 168], ["standard_hours", 1, 336], ["overnight_hours", 1, 336],
  ["finals_hours", 1, 336], ["overnight_start", 0, 23], ["overnight_end", 0, 24],
];

async function renderSetup(ctx) {
  let state;
  try { state = await call("setup.state"); }
  catch (e) { return page(t("portal.setup.title"), h("div", { class: "setup-page" }, h("p", {}, t("portal.setup.loadFailed")))); }

  /* The step's embedded editors ride the Website & Email editor's own
   * sessions (site text and theme), loaded once for the page. A campus
   * whose signed-in admin cannot load them gets the step's fallback line
   * and the editor itself, named in the step. */
  const ed = { site: new DraftSession("site"), theme: new DraftSession("theme"), ready: false, assets: [] };
  ed.site.canPublish = ctx.can("content.publish");
  ed.theme.canPublish = ctx.can("content.publish");
  /* The People step's roster and the Content step's deadline policy are
   * read once here and refreshed by their own saves. */
  const held = { roster: null, rosterFailed: false, settings: null };
  if (state.applies && !state.open) {
    try {
      // The definitions in stamped sets (26 November 2026): the screens the steps'
      // embedded editors draw fields from (identity, brand and safety text).
      await loadEditorData(["home", "portal", "panel"]);
      await ed.site.load();
      await ed.theme.load();
      try { ed.assets = (await call("editor.assets")).assets || []; } catch { ed.assets = []; }
      ed.ready = true;
    } catch { ed.ready = false; }
    if (state.providers && state.providers.roster === "standalone") {
      try { held.roster = await call("roster.list"); } catch { held.rosterFailed = true; }
    }
    try { held.settings = await call("ops.settings"); } catch { held.settings = null; }
  }

  const view = { current: null, focusedFor: null, flash: null };
  const host = h("div", { class: "setup-page" });
  const draw = (s, keep = false, flash = null) => {
    state = s;
    if (flash) view.flash = flash;
    if (!keep || !view.current || !ALL_VIEWS.includes(view.current)) view.current = firstOpen(s);
    ed.site.listeners.clear();
    ed.theme.listeners.clear();
    host.replaceChildren(...body(ctx, state, view, ed, held, draw));
    if (view.current && view.focusedFor !== view.current) {
      view.focusedFor = view.current;
      const head = host.querySelector(".setup-step-title");
      if (head) { head.tabIndex = -1; head.focus({ preventScroll: true }); }
      const where = host.querySelector(".wizard-where");
      if (where) announce(where.textContent);
    }
  };
  draw(state);
  return page(t("portal.setup.title"), host);
}

function firstOpen(s) {
  if (!s.applies || s.open) return null;
  const step = s.steps.find((x) => !x.done);
  return step ? step.step : REVIEW;
}

function body(ctx, s, view, ed, held, draw) {
  if (!s.applies) return [h("section", { class: "card" }, h("div", { html: md("portal.setup.notApplicable") }))];
  if (s.open) {
    return [notice(t("portal.setup.openDone", { name: s.openedBy || "", when: s.openedAt ? new Date(s.openedAt).toLocaleString() : "" })),
      checksSection(s)];
  }
  const out = h("div", { "aria-live": "polite" });
  if (view.flash) { const f = view.flash; view.flash = null; f(out); }
  const parts = [progressList(s, view, draw), whereLine(s, view.current)];
  if (view.current === REVIEW) parts.push(...reviewPanel(s, draw, out));
  else if (view.current === "identity") parts.push(...identityPanel(s, ed, out));
  else if (view.current === "safety") parts.push(...safetyPanel(s, ed, out));
  else if (view.current === "mail") parts.push(...mailPanel(s, draw, out));
  else if (view.current === "signin") parts.push(...signinPanel(s, view, draw, out));
  else if (view.current === "people") parts.push(...peoplePanel(s, held, draw, out));
  else if (view.current === "content") parts.push(...contentPanel(s, held, draw, out));
  parts.push(navRow(s, view, ed, draw, out), out);
  return parts;
}

function stepLabel(id) {
  return id === REVIEW ? t("portal.setup.open.title") : t(`portal.setup.${id}.title`);
}

function progressList(s, view, draw) {
  const byId = Object.fromEntries(s.steps.map((x) => [x.step, x]));
  const items = ALL_VIEWS.map((id, i) => {
    const done = id !== REVIEW && !!byId[id].done;
    const inner = [h("span", { class: "wz-n", "aria-hidden": "true" }, String(i + 1)), h("span", { class: "wz-label" }, stepLabel(id))];
    const li = h("li", { class: done ? "is-done" : "" }, ...(id === view.current
      ? inner
      : [h("button", { type: "button", class: "wz-link" }, ...inner)]));
    if (id === view.current) li.setAttribute("aria-current", "step");
    if (id !== view.current) {
      li.querySelector("button").addEventListener("click", () => { view.current = id; draw(s, true); });
    }
    return li;
  });
  return h("ol", { class: "wizard-steps setup-steps", "aria-label": t("portal.setup.progress") }, ...items);
}

function whereLine(s, current) {
  const n = ALL_VIEWS.indexOf(current) + 1;
  return h("p", { class: "wizard-where" }, t("portal.wizard.stepOf", { n: String(n), total: String(ALL_VIEWS.length), step: stepLabel(current) }));
}

function statusLine(step) {
  if (step.done) return h("p", { class: "setup-status" }, h("span", { class: "badge badge-ok" }, t("portal.setup.done")),
    step.recorded ? h("span", { class: "small" }, ` ${t("portal.setup.doneBy", { name: step.recorded.by })}`) : null);
  return h("p", { class: "setup-status" }, h("span", { class: "badge badge-danger" }, t("portal.setup.todo")));
}

const BODY_STEPS = new Set(["safety"]);

function stepHead(id, step) {
  const kids = [h("h3", { class: "setup-step-title" }, stepLabel(id)), statusLine(step)];
  if (BODY_STEPS.has(id)) kids.push(h("div", { html: md(`portal.setup.${id}.body`) }));
  return kids;
}

/* ---- the embedded editors (the Website & Email editor's own machinery) ---- */

/* One registry field, in place: its label and the editor's own control,
 * writing into the step's draft session. */
function editorField(session, key, assets, labelKey = null) {
  const f = FIELD_BY_KEY[key];
  if (!f) return null;
  const ctl = controlFor(f, clone(session.current(key) ?? f.default), (v) => session.set(key, v), assets);
  const label = labelKey ? t(labelKey) : fieldLabel(session, f);
  const head = ctl.labelled
    ? h("p", { class: "field-label", id: `${ctl.id}-label` }, label)
    : h("label", { for: ctl.id, class: "field-label" }, label);
  return h("div", { class: "edit-field card setup-field" }, head, ctl.el);
}

function editorFallback() {
  return h("p", {}, t("portal.setup.editorUnavailable", { content: t("portal.nav.content") }), " ",
    h("a", { href: "#/content" }, t("editor.heading")));
}

/* Save a step's sessions the editor's way (Save publishes for whoever may;
 * anyone else's changes go to the shared draft, and the step's evidence —
 * which reads published values — says so when Next is pressed). */
async function saveSession(session, out) {
  try {
    const r = await session.saveLive();
    if (r.conflicts && r.conflicts.length) {
      out.replaceChildren(h("div", { class: "alert alert-error", role: "alert" }, t("editor.conflict.heading")));
      return false;
    }
    out.replaceChildren(notice(r.published
      ? t("editor.msg.published", { n: String(r.version) })
      : t("editor.msg.draftSaved"), r.published ? "success" : "info"));
    return true;
  } catch (e) {
    if (e.body && Array.isArray(e.body.problems)) out.replaceChildren(problemsPanel(e.body.problems, { session, retry: () => saveSession(session, out) }));
    else showError(e, out);
    return false;
  }
}

function saveRow(sessions, out) {
  const b = h("button", { type: "button", class: "btn btn-primary" }, t("editor.saveLive"));
  b.addEventListener("click", async () => {
    for (const s of sessions) if (s.dirty && !(await busy(b, () => saveSession(s, out), t("portal.working")))) return;
  });
  return h("div", { class: "btn-row btn-row-end" }, b);
}

/* ---- Step 1: identity ---- */

function identityPanel(s, ed, out) {
  const step = s.steps.find((x) => x.step === "identity");
  const kids = [...stepHead("identity", step), identityFacts(s)];
  if (!ed.ready) { kids.push(editorFallback()); return kids; }
  for (const key of IDENTITY_KEYS) kids.push(editorField(ed.site, key, ed.assets));
  kids.push(h("h4", {}, t("portal.setup.identity.colours")), tokenControls(ed.theme), saveRow([ed.site, ed.theme], out));
  return kids;
}

function identityFacts(s) {
  const rows = [
    [t("portal.setup.identity.program"), s.campus.programName],
    [t("portal.setup.identity.domain"), s.campus.domain],
    [t("portal.setup.identity.zone"), s.campus.timeZone],
  ];
  return h("ul", { class: "setup-facts" }, rows.map(([k, v]) => h("li", {}, h("strong", {}, `${k}: `), String(v || ""))));
}

/* The theme editor's token controls, in place (surface: all), with its
 * readability verdict under them. Publishing is refused while any pair is
 * unreadable — the editor's own rule, unchanged. */
function tokenControls(session) {
  const contrastLine = h("p", { "aria-live": "polite" });
  const drawContrast = () => {
    const problems = contrastProblems(session.proposed());
    contrastLine.replaceChildren(h("span", { class: `badge ${problems.length ? "badge-danger" : ""}` },
      problems.length ? t("editor.contrast.bad", { count: String(problems.length) }) : t("editor.contrast.ok")));
  };
  session.on(drawContrast);
  const rows = TOKENS.map((tok) => {
    const key = `tokens.${tok.key}`;
    const val = resolveTokens(session.proposed(), null)[tok.key];
    const id = `setup-tok-${tok.key.replace(/\./g, "-")}`;
    let ctl;
    if (tok.type === "color") {
      const picker = h("input", { type: "color", id, value: val });
      const hex = h("input", { type: "text", id: `${id}-hex`, value: val, maxlength: 7, pattern: "#[0-9a-fA-F]{6}", "aria-label": `${tok.label} — ${t("editor.theme.hex")}`, class: "hex-input" });
      picker.addEventListener("input", () => { hex.value = picker.value; session.set(key, picker.value.toLowerCase()); });
      hex.addEventListener("change", () => { if (/^#[0-9a-f]{6}$/i.test(hex.value)) { picker.value = hex.value; session.set(key, hex.value.toLowerCase()); } else hex.value = picker.value; });
      ctl = h("div", { class: "cluster" }, picker, " ", hex);
    } else if (tok.type === "font") {
      ctl = h("select", { id }, tok.options.map((o) => h("option", { value: o, selected: o === val }, o)));
      ctl.addEventListener("change", () => session.set(key, ctl.value));
    } else {
      ctl = h("input", { type: "number", id, value: val, min: tok.min, max: tok.max, step: tok.step || 1 });
      ctl.addEventListener("change", () => { const n = Number(ctl.value); if (Number.isFinite(n)) session.set(key, Math.min(tok.max, Math.max(tok.min, n))); });
    }
    return h("div", { class: "token-row setup-token", "data-tooling": "" },
      h("label", { for: id, class: "field-label" }, tok.label), ctl);
  });
  drawContrast();
  return h("div", { class: "stack" }, h("div", { class: "setup-tokens" }, ...rows), contrastLine);
}

/* ---- Step 2: safety content ---- */

function safetyPanel(s, ed, out) {
  const step = s.steps.find((x) => x.step === "safety");
  const kids = [...stepHead("safety", step)];
  if (!ed.ready) { kids.push(editorFallback()); return kids; }
  for (const key of SAFETY_KEYS) {
    const st = (s.safety || []).find((x) => x.key === key);
    kids.push(h("div", { class: "setup-safety-head" },
      h("span", { class: `badge ${st && st.changed ? "" : "badge-danger"}` },
        t(st && st.changed ? "portal.setup.safety.changed" : "portal.setup.safety.unchanged"))));
    kids.push(editorField(ed.site, key, ed.assets, SAFETY_LABELS[key]));
  }
  kids.push(h("h4", {}, t("portal.setup.safety.docs")), h("div", { html: md("portal.setup.safety.readLine") }),
    docBlock(t("portal.setup.safety.confidentiality"), CONFIDENTIALITY),
    docBlock(t("portal.setup.safety.aiUse"), AI_POLICY),
    saveRow([ed.site], out));
  return kids;
}

/* A fixed program document, to read in place (the portal's own rendering). */
function docBlock(name, doc) {
  return h("div", { class: "setup-doc-block" }, h("h5", {}, name),
    h("div", { class: "policy-doc setup-doc" },
      doc.version ? h("p", { class: "muted small" }, `${doc.version}${doc.updated ? ` · ${doc.updated}` : ""}`) : null,
      (doc.sections || []).map((sec) => h("section", { class: "policy-section policy-info" },
        h("h6", {}, sec.heading), h("div", { html: sec.html })))));
}

/* ---- Step 3: mail (the route picker and the test, as built in W3) ---- */

function mailPanel(s, draw, out) {
  const step = s.steps.find((x) => x.step === "mail");
  const kids = [...stepHead("mail", step)];
  const route = (s.mail && s.mail.route) || "campus";
  const central = (s.mail && s.mail.centralService) || "";
  const radios = ["campus", "central"].map((r) => {
    const input = h("input", { type: "radio", name: "mc-mail-route", value: r });
    if (r === route) input.checked = true;
    if (r === "central" && !central) input.disabled = true;
    return h("label", { class: "setup-route" }, input, " ", t(r === "campus" ? "portal.setup.mail.routeCampus" : "portal.setup.mail.routeCentral"));
  });
  const save = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.setup.mail.routeSave"));
  save.addEventListener("click", async () => {
    const picked = document.querySelector("input[name='mc-mail-route']:checked");
    if (!picked) return;
    try { const ns = await busy(save, () => call("setup.mailroute", { route: picked.value }), t("portal.working")); draw(ns, true); }
    catch (x) { showError(x, out); }
  });
  const b = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.setup.mail.test"));
  b.addEventListener("click", async () => {
    try {
      const r = await busy(b, () => call("setup.testmail"), t("portal.working"));
      if (r && r.state) draw(r.state, true);
      else out.replaceChildren(notice(t("portal.setup.mail.sent")));
    } catch (x) { showError(x, out); }
  });
  kids.push(h("div", { class: "stack" },
    h("p", {}, h("strong", {}, t("portal.setup.mail.routeLabel"))),
    ...radios,
    central ? h("p", { class: "small" }, t("portal.setup.mail.centralName", { name: central })) : null,
    h("div", { class: "btn-row" }, save, b),
    h("p", { class: "help" }, step.evidence && step.evidence.met
      ? (step.evidence.delivered === false ? t("portal.setup.mail.evidenceAccepted") : t("portal.setup.mail.evidenceYes"))
      : t("portal.setup.mail.evidenceNo"))));
  return kids;
}

/* ---- Step 4: sign-in ---- */

function signinPanel(s, view, draw, out) {
  const step = s.steps.find((x) => x.step === "signin");
  const ev = step.evidence || {};
  const kids = [...stepHead("signin", step),
    h("div", { html: md(ev.how === "connect" ? "portal.setup.signin.connect" : "portal.setup.signin.standalone") })];
  if (ev.met) {
    if (ev.how !== "connect") kids.push(h("p", { class: "small" }, t("portal.setup.signin.count", { n: String(ev.signins || 0) })));
  } else {
    kids.push(h("p", { class: "small" }, t("portal.setup.signin.none")));
    const people = s.steps.find((x) => x.step === "people");
    if (ev.how !== "connect" && people && !(people.evidence && people.evidence.admins && people.evidence.admins.length)) {
      kids.push(h("p", { class: "small" }, t("portal.setup.signin.needPerson")));
    }
  }
  const again = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.setup.signin.checkAgain"));
  again.addEventListener("click", async () => {
    try { draw(await busy(again, () => call("setup.state"), t("portal.working")), true); }
    catch (x) { showError(x, out); }
  });
  kids.push(h("div", { class: "btn-row" },
    h("a", { class: "btn btn-secondary", href: "/portal/", target: "_blank", rel: "noopener" }, t("portal.setup.signin.openDoor")),
    again));
  return kids;
}

/* ---- Step 5: people ---- */

function peoplePanel(s, held, draw, out) {
  const step = s.steps.find((x) => x.step === "people");
  const kids = [...stepHead("people", step)];
  const admins = (step.evidence && step.evidence.admins) || [];
  kids.push(h("p", {}, h("strong", {}, `${t("portal.setup.people.admins")}: `), admins.length ? admins.join(", ") : t("portal.setup.people.none")));
  if (held.roster) kids.push(rosterPart(s, held, draw, out));
  else if (held.rosterFailed) {
    kids.push(h("p", {}, t("portal.setup.people.loadFailed"), " ",
      h("a", { href: "#/directory?view=roster" }, t("portal.setup.people.roster"))));
  }
  kids.push(h("p", {}, h("strong", {}, `${t("portal.setup.people.platform")}: `),
    s.platformAdmins.length ? s.platformAdmins.join(", ") : t("portal.setup.people.none")),
    h("div", { html: md("portal.setup.people.platformNote") }),
    h("p", {}, h("a", { href: "#/directory?view=roster" }, t("portal.setup.people.roster"))));
  return kids;
}

/* The Campus Roster's add form, in place (the Membership page's own form),
 * and each person without a password their set-password link. */
function rosterPart(s, held, draw, out) {
  const r = held.roster;
  const boxes = r.labels.map((label) => {
    const box = h("input", { type: "checkbox", value: label });
    return { box, node: h("label", { class: "check" }, box, " ", label) };
  });
  const nameIn = h("input", { type: "text", id: "setup-roster-name", class: "entry", autocomplete: "name" });
  const emailIn = h("input", { type: "email", id: "setup-roster-email", class: "entry", autocomplete: "email" });
  const addBtn = h("button", { type: "submit", class: "btn btn-secondary" }, t("member.roster.add"));
  const form = h("form", { class: "stack" },
    h("div", { class: "field" }, h("label", { for: "setup-roster-name" }, t("member.col.name")), nameIn),
    h("div", { class: "field" }, h("label", { for: "setup-roster-email" }, t("member.col.email")), emailIn),
    h("fieldset", { class: "field" }, h("legend", {}, t("member.roster.roles")), ...boxes.map((b) => b.node)),
    h("div", { class: "btn-row" }, addBtn));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    try {
      const res = await busy(addBtn, () => call("roster.add", {
        name: nameIn.value, email: emailIn.value,
        roles: boxes.filter((b) => b.box.checked).map((b) => b.box.value),
      }), t("portal.working"));
      try { held.roster = await call("roster.list"); } catch { /* the list below keeps its last read */ }
      const ns = await call("setup.state");
      draw(ns, true, (o) => o.replaceChildren(notice(t("member.roster.added", { name: res.person.name }))));
    } catch (x) { showError(x, out); }
  });
  const people = (r.people || []).map((p) => {
    const kids = [h("span", {}, `${p.name} — ${(p.roles && p.roles.length ? p.roles.join(", ") : "—")}`)];
    if (!p.hasPassword) {
      const linkBtn = h("button", { type: "button", class: "btn btn-secondary btn-small" }, t("member.roster.setupLink"));
      linkBtn.addEventListener("click", async () => {
        try {
          const res = await busy(linkBtn, () => call("roster.setupLink", { personId: p.id }), t("portal.working"));
          const link = h("input", { type: "text", readonly: true, class: "entry", value: `${location.origin}${res.url}` });
          link.addEventListener("focus", () => link.select());
          out.replaceChildren(h("p", { class: "small" }, t("member.roster.linkReady", { name: p.name })), link);
        } catch (x) { showError(x, out); }
      });
      kids.push(" ", linkBtn);
    }
    return h("li", {}, ...kids);
  });
  return h("div", { class: "stack" }, form,
    people.length ? h("ul", { class: "setup-facts" }, ...people) : null);
}

/* ---- Step 6: program content ---- */

function contentPanel(s, held, draw, out) {
  const step = s.steps.find((x) => x.step === "content");
  const kids = [...stepHead("content", step), deadlinePart(held, draw, out)];
  const links = [h("li", {}, h("a", { href: "#/ops/settings" }, t("portal.setup.content.settings"))),
    h("li", {}, h("a", { href: "#/content?tab=email" }, t("portal.setup.content.mail"))),
    h("li", {}, h("a", { href: "#/content?tab=forms" }, t("portal.setup.content.forms")))];
  if (s.providers && s.providers.resources === "standalone") links.push(h("li", {}, h("a", { href: "#/local-resources" }, t("portal.setup.content.resources"))));
  kids.push(h("ul", { class: "setup-facts" }, ...links));
  return kids;
}

/* The deadline windows, in place: the current policy's hours, saved as a
 * new policy put in use — Operations › Settings' own act (ops.policy.create). */
function deadlinePart(held, draw, out) {
  const st = held.settings;
  if (!st) return h("p", {}, h("a", { href: "#/ops/settings?set=deadlines.policies" }, t("portal.setup.content.settings")));
  const row = (st.settings || []).find((x) => x.key === "deadlines.policy_version");
  const current = (st.policies || []).find((p) => row && Number(p.version) === Number(row.value)) || (st.policies || [])[0];
  if (!current) return h("p", {}, h("a", { href: "#/ops/settings?set=deadlines.policies" }, t("portal.setup.content.settings")));
  const now = t("ops.wiz.deadlines.now", { d: String(current.decision_hours), s: String(current.standard_hours), o: String(current.overnight_hours), f: String(current.finals_hours) });
  const inputs = {};
  const fields = POLICY_FIELDS.map(([k, min, max]) => {
    const input = h("input", { type: "number", id: `setup-pol-${k}`, value: current[k], min, max, step: 1 });
    inputs[k] = input;
    return field(`setup-pol-${k}`, t(`ops.wiz.deadlines.${k}`), input);
  });
  const save = h("button", { type: "button", class: "btn btn-primary" }, t("editor.saveLive"));
  save.addEventListener("click", async () => {
    const body = { makeCurrent: true, expectedVersion: row ? row.version : undefined };
    for (const [k] of POLICY_FIELDS) body[k] = Number(inputs[k].value);
    try {
      await busy(save, () => call("ops.policy.create", body), t("portal.working"));
      try { held.settings = await call("ops.settings"); } catch { /* the form keeps its last read */ }
      const ns = await call("setup.state");
      draw(ns, true, (o) => o.replaceChildren(notice(t("portal.setup.content.saved"))));
    } catch (x) { showError(x, out); }
  });
  return h("div", { class: "stack" },
    h("h4", {}, t("portal.setup.content.deadlines")),
    h("p", { class: "small" }, t("portal.setup.content.current", { now })),
    ...fields,
    h("div", { class: "btn-row btn-row-end" }, save));
}

/* ---- The go-live review ---- */

function reviewPanel(s, draw, out) {
  const kids = [h("h3", { class: "setup-step-title" }, t("portal.setup.open.title")),
    h("div", { html: md("portal.setup.open.body") }),
    h("ul", { class: "setup-summary" }, s.steps.map((step) => h("li", {},
      h("strong", {}, stepLabel(step.step)), " ",
      h("span", { class: `badge ${step.done ? "badge-ok" : "badge-danger"}` }, t(step.done ? "portal.setup.done" : "portal.setup.todo")),
      step.recorded ? h("span", { class: "small" }, ` ${t("portal.setup.doneBy", { name: step.recorded.by })}`) : null))),
    checksSection(s)];
  const missing = s.steps.filter((x) => !x.done).map((x) => stepLabel(x.step));
  const checksOk = (s.checks || []).every((c) => c.ok);
  if (missing.length) {
    kids.push(h("p", {}, h("strong", {}, `${t("portal.setup.open.missing")}: `), missing.join(", ")));
  } else if (!checksOk) {
    kids.push(h("p", {}, t("portal.setup.open.checksBlocking")));
  } else {
    const b = h("button", { type: "button", class: "btn btn-primary btn-glow" }, t("portal.setup.open.button"));
    b.addEventListener("click", async () => {
      if (!(await confirmDialog({ title: () => t("portal.setup.open.button"), body: () => t("portal.setup.open.confirmBody"), confirmLabel: () => t("portal.setup.open.button") }))) return;
      try { draw(await busy(b, () => call("setup.open"), t("portal.working"))); }
      catch (x) { showError(x, out); }
    });
    kids.push(h("div", { class: "btn-row btn-row-end" }, b));
  }
  return kids;
}

function checksSection(s) {
  const list = (s.checks || []).map((c) => h("li", {},
    h("strong", {}, `${t(`portal.setup.check.${c.id}`)}: `),
    h("span", { class: c.ok ? "badge" : "badge badge-danger" }, t(c.ok ? "portal.setup.check.pass" : "portal.setup.check.fail")),
    ` — ${c.detail || ""}`));
  return section(t("portal.setup.checksTitle"), h("ul", { class: "setup-facts" }, list));
}

/* ---- Back and Next ---- */

function navRow(s, view, ed, draw, out) {
  const idx = ALL_VIEWS.indexOf(view.current);
  const back = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.wizard.back"));
  back.hidden = idx <= 0;
  back.addEventListener("click", () => { view.current = ALL_VIEWS[idx - 1]; draw(s, true); });
  const kids = [back];
  if (view.current !== REVIEW) {
    const next = h("button", { type: "button", class: "btn btn-primary btn-glow btn-push" },
      view.current === "content" ? t("portal.setup.open.title") : t("portal.wizard.next"));
    next.addEventListener("click", () => advance(s, view, ed, draw, out, next));
    kids.push(next);
  }
  return h("div", { class: "btn-row setup-nav" }, ...kids);
}

/* Next: save the step's edits, then let the server confirm the step — it
 * refuses until the step's evidence stands, and the refusal is shown here.
 * A step already done just moves on. */
async function advance(s, view, ed, draw, out, btn) {
  const id = view.current;
  const sessions = id === "identity" ? [ed.site, ed.theme] : id === "safety" ? [ed.site] : [];
  for (const sess of sessions) {
    if (sess.dirty && !(await busy(btn, () => saveSession(sess, out), t("portal.working")))) return;
  }
  let ns = s;
  if (sessions.length) { try { ns = await call("setup.state"); } catch { ns = s; } }
  const step = ns.steps.find((x) => x.step === id);
  if (step && !step.done) {
    try { ns = await busy(btn, () => call("setup.confirm", { step: id }), t("portal.working")); }
    catch (e) {
      try { ns = await call("setup.state"); } catch { /* keep the last state */ }
      draw(ns, true, (o) => showError(e, o));
      return;
    }
  }
  view.current = ALL_VIEWS[ALL_VIEWS.indexOf(id) + 1];
  draw(ns, true);
}
