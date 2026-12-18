/* Operations hosts the existing Admin-only testing controls. The old Testing address redirects
 * there; environment checks, destructive confirmations and server capabilities remain authoritative. */

import { call } from "../lib/api.js";
import { h, clear, t, md, section, foldCard, table, notice, showError, confirmDialog, when, whenBrief, announce, field, landOnSetting, listBar, statusLabel, midSentence, viewAsButton } from "./ui.js";
import { scenarioGuidePill, registerGuideCatalogue, openScenarioGuide } from "./scenario-guide.js";

function counts(st) {
  const row = (key, n) => [h("dt", {}, t(key)), h("dd", {}, String(n))];
  return h("dl", { class: "profile-list" },
    row("testing.counts.people", st.counts.people), row("testing.counts.spills", st.counts.spills),
    row("testing.counts.mail", st.counts.mail), row("testing.counts.notes", st.counts.notes));
}

/* The fictional load, driven stage by stage (netlify/lib/testing.mjs › loadFictionalStep) so
 * the page shows real progress while it runs: the people stage answers with its own count,
 * then the scenario stage answers one scenario at a time with where it got to. The totals
 * the completion line reports are the stages' own counts added up — what this load actually
 * added, counted by the server as it went, never typed in here. A stage that fails stops
 * the run and the error shows in place of the completion line; loading again resumes,
 * because every stage skips what is already here. */
async function runLoad(out) {
  const line = h("p", { class: "run-lead", role: "status" }, t("testing.loading"));
  out.replaceChildren(line);
  const totals = { people: 0, cases: 0, scenarios: 0 };
  /* One token for the whole run: the server holds the load for this run alone,
   * so a second press (or a second window) cannot interleave its walk with
   * this one (netlify/lib/testing.mjs › the load claim). */
  const loadToken = `load-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  const people = await call("testing.loadStep", { stage: "people", loadToken });
  totals.people += people.created || 0;
  line.textContent = t("testing.loading.people", { people: String(people.people) });
  await call("testing.loadStep", { stage: "applicants", loadToken });
  const spills = await call("testing.loadStep", { stage: "spills", loadToken });
  totals.cases += spills.spills || 0;
  for (let from = 0; ; ) {
    const step = await call("testing.loadStep", { stage: "scenarios", from, loadToken });
    totals.people += step.people || 0;
    totals.cases += step.cases || 0;
    totals.scenarios += step.loaded || 0;
    if (!step.total) break;
    line.textContent = t("testing.loading.scenarios", { done: String(step.done), total: String(step.total) });
    if (!step.more) break;
    from = step.done;
  }
  out.replaceChildren(notice(t("testing.loaded", { people: String(totals.people), cases: String(totals.cases), scenarios: String(totals.scenarios) })));
}

function switchCard(ctx, st, rerender) {
  const out = h("div", { "aria-live": "polite" });
  if (!st.on) {
    const on = h("button", { type: "button", class: "btn btn-primary" }, t("testing.turnOn"));
    on.addEventListener("click", async () => {
      on.disabled = true;
      try {
        // Switching on loads the fictional data as part of the same press — no separate
        // Load press. The progress and the completion line show in `out`, then the page
        // redraws on state, as the Load button's own run does.
        await call("testing.set", { on: true });
        await ctx.refreshMe();
        await runLoad(out);
        setTimeout(rerender, 1200);
      } catch (e) { showError(e, out); on.disabled = false; setTimeout(rerender, 2500); }
    });
    return section(t("testing.state.off"), h("div", { html: md("testing.onWarning") }), h("div", { class: "btn-row btn-row-end" }, on), out);
  }
  const off = h("button", { type: "button", class: "btn btn-danger" }, t("testing.turnOff"));
  off.addEventListener("click", async () => {
    const typed = await confirmDialog({
      title: () => t("testing.turnOff"), danger: true, confirmLabel: () => t("testing.turnOff"),
      body: () => h("div", { html: md("testing.offConfirm", { spills: String(st.counts.spills), mail: String(st.counts.mail), people: String(st.counts.people) }) }),
      input: { label: () => t("testing.offConfirm.label"), required: true },
    });
    if (!typed) return;
    off.disabled = true;
    try { await call("testing.set", { on: false, confirm: typed }); await ctx.refreshMe(); rerender(); }
    catch (e) { showError(e, out); off.disabled = false; }
  });
  const load = h("button", { type: "button", class: "btn btn-primary" }, t("testing.load"));
  load.addEventListener("click", async () => {
    load.disabled = true;
    try {
      await runLoad(out);
      setTimeout(rerender, 1200);
    } catch (e) { showError(e, out); }
    finally { load.disabled = false; }
  });
  return section(t("testing.state.on"), counts(st),
    st.identityReady ? null : h("div", { class: "alert alert-info", html: md("testing.identityMissing") }),
    h("p", { class: "help" }, t("testing.load.help")),
    h("div", { class: "btn-row btn-row-end" }, off, load), out);
}

function tryCard() {
  return foldCard(t("testing.try.heading"), false, h("ul", {},
    h("li", {}, h("a", { href: "/", target: "_blank", rel: "noopener" }, t("testing.try.home"))),
    h("li", {}, h("a", { href: "/?edit=1", target: "_blank", rel: "noopener" }, t("testing.try.homeEdit"))),
    h("li", {}, t("testing.try.mailbox"))));
}

/* The one Act As button, shared by the people card and the scenario catalogue: same button,
 * same testing.actAs action, same landing. Acting as someone ends this session, as before. */
function actAsButton(p, out) {
  const b = h("button", { type: "button", class: "btn btn-small btn-secondary", "aria-label": `${t("testing.people.actAs")}: ${p.name}` }, t("testing.people.actAs"));
  b.addEventListener("click", async () => {
    b.disabled = true;
    try { await call("testing.actAs", { personId: p.id }); location.hash = "#/"; location.reload(); }
    catch (e) { showError(e, out); b.disabled = false; }
  });
  return b;
}

/* The scenario catalogue (Set 2): every scenario in the registry, what it verifies, whose eyes
 * to see it through, and its live state — on this page, between the switch and the people.
 * Search and filters narrow the rows already here, the case queue's find pattern. A row's
 * Verifies cell folds to its first sentence; opening it shows the whole verification note.
 * The library stands as one fold per workflow group, each folded to its coverage line (the
 * owner, 25 November 2026: everything on this page starts collapsed, so the page reads as an
 * index instead of one long scroll). While the find box or a filter is narrowing the list, the
 * groups with matches stand open and the rest step aside, so a search shows its results the
 * way the single table did; a group the reader opened is remembered across this card's
 * redraws, the Today page's fold pattern. The find box, the filters and Reset All stay in the
 * library's own card above the folds, visible whether the groups are open or shut. */
/* The catalogue section draws with the page and fills itself in when the browser idles (the
 * speed fixes, 2 December 2026): its read is the Testing page's heaviest, and the page used to
 * wait for it before anything below it drew. The section and its heading are there from the
 * start; the rows arrive a moment later, the way they always did once the read answered. */
function catalogueCard(ctx, rerender, openGuideId = null) {
  const holder = h("div", {}, h("p", { class: "muted" }, t("portal.working")));
  const card = section(t("testing.catalogue.heading"), holder);
  let started = false;
  const fill = async () => {
    if (started) return;
    started = true;
    try { holder.replaceChildren(...(await catalogueBody(ctx, rerender, openGuideId))); }
    catch (e) { showError(e, holder); }
  };
  if (typeof requestIdleCallback === "function") requestIdleCallback(() => { fill(); }, { timeout: 2000 });
  else setTimeout(fill, 300);
  return [card];
}

async function catalogueBody(ctx, rerender, openGuideId = null) {
  const { scenarios } = await call("testing.catalogue");
  const out = h("div", { "aria-live": "polite" });
  const workflows = [...new Set(scenarios.map((s) => s.workflow))];
  const coverageOf = (w) => {
    const all = scenarios.filter((s) => s.workflow === w);
    return `${w}: ${t("testing.catalogue.coverage", { n: String(all.filter((s) => s.loaded).length), m: String(all.length) })}`;
  };
  const rows = scenarios.map((s) => {
    const statusKey = s.guided ? "guided" : s.loaded && s.liveStatus ? s.liveStatus : s.status;
    const actAs = s.actAs ? actAsButton({ id: s.actAs.personId, name: s.actAs.name }, out) : null;
    const reset = s.loaded && !s.guided ? h("button", { type: "button", class: "btn btn-small btn-secondary", "aria-label": `${t("testing.catalogue.reset")}: ${s.id} ${s.name}` }, t("testing.catalogue.reset")) : null;
    if (reset) reset.addEventListener("click", async () => {
      const ok = await confirmDialog({ title: () => t("testing.catalogue.reset"), body: () => t("testing.catalogue.resetConfirm"), confirmLabel: () => t("testing.catalogue.reset") });
      if (!ok) return;
      reset.disabled = true;
      try { await call("testing.resetScenario", { scenarioId: s.id }); rerender(); }
      catch (e) { showError(e, out); reset.disabled = false; }
    });
    // The guide's source for this row (scenario-guide.js): the glowing ID pill is the
    // guide's only launch point; the scenario name beside it stays the case link it
    // always was and opens no guide.
    const source = { id: s.id, name: s.name, workflow: s.workflow, guide: s.guide || null, link: s.link,
      spillId: s.spillId, viewAs: s.viewAs, guided: !!s.guided, actAs: s.actAs,
      canReset: !!(s.loaded && !s.guided), onAfterReset: rerender };
    const pill = s.guide ? scenarioGuidePill(ctx, source) : null;
    return { s, statusKey, actAs, reset, source, pill };
  });
  const cols = [
    { label: t("testing.catalogue.col.scenario"), sort: (r) => `${r.s.id} ${r.s.name}`, cell: (r) => h("span", {}, r.pill || h("span", { "data-data": "" }, r.s.id), " ", h("span", { "data-data": "" }, r.s.link ? h("a", { href: r.s.link }, r.s.name) : r.s.name), h("span", { class: "btn-row" }, r.actAs, r.reset), r.s.noteCount ? h("span", { class: "small muted" }, `${t("testing.counts.notes")}: ${r.s.noteCount}`) : null) },
    { label: t("testing.catalogue.col.workflow"), sort: (r) => r.s.workflow, cell: (r) => h("span", { "data-data": "" }, r.s.workflow) },
    { label: t("testing.catalogue.col.viewAs"), sort: (r) => r.s.viewAs.join(", "), cell: (r) => h("span", { "data-data": "" }, r.s.viewAs.join(", ")) },
    { label: t("testing.catalogue.col.urgency"), sort: (r) => r.s.urgency, cell: (r) => h("span", { "data-data": "" }, r.s.urgency) },
    { label: t("testing.catalogue.col.status"), sort: (r) => (r.s.guided ? t("testing.catalogue.guided") : statusLabel("case", r.statusKey)), cell: (r) => h("span", { "data-data": "" }, r.s.guided ? t("testing.catalogue.guided") : statusLabel("case", r.statusKey)) },
    { label: t("testing.catalogue.col.verifies"), cell: (r) => h("details", {}, h("summary", {}, r.s.verifies.split(". ")[0] + (r.s.verifies.includes(". ") ? "." : "")), h("p", { "data-data": "" }, r.s.verifies)) },
  ];
  const find = h("input", { type: "search", id: "catalogue-find", autocomplete: "off" });
  const filter = (id, labelKey, values, labelOf) => h("select", { id },
    h("option", { value: "" }, t(labelKey)),
    values.map((v) => h("option", { value: v }, labelOf(v))));
  const wf = filter("catalogue-filter-workflow", "testing.catalogue.filter.workflow", [...new Set(scenarios.map((s) => s.workflow))], (v) => v);
  const stf = filter("catalogue-filter-status", "testing.catalogue.filter.status", [...new Set(rows.map((r) => r.statusKey))], (v) => statusLabel("case", v));
  const vf = filter("catalogue-filter-viewas", "testing.catalogue.filter.viewAs", [...new Set(scenarios.flatMap((s) => s.viewAs))], (v) => v);
  const holder = h("div");
  // Guided rows are always present (they seed nothing); the seeded rows appear once any
  // of them is loaded, and before that the section shows the guided rows alone.
  const anyLoaded = scenarios.some((s) => s.loaded && !s.guided);
  const rowText = (r) => [r.s.id, r.s.name, r.s.workflow, r.s.viewAs.join(" "), r.s.urgency, r.s.guided ? t("testing.catalogue.guided") : statusLabel("case", r.statusKey), r.s.verifies].join(" ").toLowerCase();
  const openGroups = new Set();
  const draw = () => {
    const q = find.value.trim().toLowerCase();
    const base = anyLoaded ? rows : rows.filter((r) => r.s.guided);
    const shown = base.filter((r) => (!wf.value || r.s.workflow === wf.value)
      && (!stf.value || r.statusKey === stf.value)
      && (!vf.value || r.s.viewAs.includes(vf.value))
      && (!q || rowText(r).includes(q)));
    const narrowing = Boolean(q || wf.value || stf.value || vf.value);
    const empty = !anyLoaded && !shown.length && !narrowing
      ? t("testing.catalogue.empty") : t("testing.catalogue.noMatch");
    if (narrowing && !shown.length) {
      holder.replaceChildren(table(cols, [], { caption: t("testing.catalogue.heading"), empty }));
      return;
    }
    const folds = [];
    for (const w of workflows) {
      const group = shown.filter((r) => r.s.workflow === w);
      if (narrowing && !group.length) continue;
      const title = coverageOf(w);
      const fold = foldCard(title, narrowing || openGroups.has(w),
        group.length ? table(cols, group, { caption: title }) : h("p", { class: "small muted" }, t("testing.catalogue.empty")));
      fold.classList.add("catalogue-group");
      fold.addEventListener("toggle", () => { if (fold.open) openGroups.add(w); else openGroups.delete(w); });
      folds.push(fold);
    }
    if (!folds.length) { holder.replaceChildren(table(cols, [], { caption: t("testing.catalogue.heading"), empty })); return; }
    holder.replaceChildren(...folds);
  };
  // Reset All Scenarios: every loaded scenario back to its seeded state in one press, behind
  // the same confirmDialog the per-scenario reset uses — with the danger styling the switch
  // card's turn-off confirmation uses, as this undoes work across the whole library at once.
  // Shown only once something is loaded; before that there is nothing to put back.
  const resetAll = anyLoaded ? h("button", { type: "button", class: "btn btn-danger" }, t("testing.catalogue.resetAll")) : null;
  if (resetAll) resetAll.addEventListener("click", async () => {
    const ok = await confirmDialog({ title: () => t("testing.catalogue.resetAll"), danger: true, body: () => t("testing.catalogue.resetAllConfirm"), confirmLabel: () => t("testing.catalogue.resetAll") });
    if (!ok) return;
    // The portal's busy pattern (coordinator.js, ops.js): the button disables, carries
    // aria-busy and reads as working for the whole run — a reset of the full library
    // takes long enough that a bare disabled button reads as a hang. On success the
    // rerender replaces the button; on failure its label and state come back.
    const label = [...resetAll.childNodes];
    resetAll.disabled = true;
    resetAll.setAttribute("aria-busy", "true");
    resetAll.replaceChildren(t("portal.working"));
    try { await call("testing.resetAllScenarios"); rerender(); }
    catch (e) { showError(e, out); resetAll.disabled = false; resetAll.removeAttribute("aria-busy"); resetAll.replaceChildren(...label); }
  });
  find.addEventListener("input", draw);
  for (const f of [wf, stf, vf]) f.addEventListener("change", draw);
  draw();
  // The card's cross-references open from this catalogue while it stands, and a
  // ?guide=SC-## arrival (a cross-reference pressed anywhere else in the portal)
  // opens that scenario's guide over the library it landed on.
  registerGuideCatalogue(new Map(rows.filter((r) => r.source.guide).map((r) => [r.s.id, r.source])));
  if (openGuideId) {
    const row = rows.find((r) => r.s.id === openGuideId);
    if (row && row.source.guide) openScenarioGuide(ctx, row.source, row.pill);
  }
  return [...(resetAll ? [h("div", { class: "btn-row" }, resetAll)] : []),
    listBar({ search: find, searchLabel: t("testing.catalogue.find"), filters: [[wf, t("testing.catalogue.filter.workflow")], [stf, t("testing.catalogue.filter.status")], [vf, t("testing.catalogue.filter.viewAs")]] }),
    out, holder];
}

function peopleCard(ctx, people) {
  const out = h("div", { "aria-live": "polite" });
  // Every fictional person is listed, as the section's help promises: one whose account is not
  // active has no Act As button (acting as them is refused server-side too), but they are listed.
  // Beside Act As, an Admin holding the view-as capability gets the shared read-only View As
  // button (ui.js › viewAsButton): the server allows a fictional target only while Development
  // Mode is on, which is the only state this card is drawn in.
  const rows = people.map((p) => {
    const b = p.intranet_active ? actAsButton(p, out) : null;
    const va = p.intranet_active && ctx.can("admin.viewas") ? viewAsButton(ctx, p.id) : null;
    // A fictional trainee (no supporter ID) can be put back to the start of onboarding.
    const reset = !p.ssid && (p.intranet_roles || []).length ? h("button", { type: "button", class: "btn btn-small btn-secondary", "aria-label": `${t("testing.people.reset")}: ${p.name}` }, t("testing.people.reset")) : null;
    if (reset) reset.addEventListener("click", async () => {
      const ok = await confirmDialog({ title: () => t("testing.people.resetTitle", { name: p.name }), body: () => t("testing.people.resetBody"), confirmLabel: () => t("testing.people.reset") });
      if (!ok) return;
      reset.disabled = true;
      try { await call("testing.reset", { personId: p.id }); clear(out).appendChild(notice(t("testing.people.resetDone", { name: p.name }))); announce(t("testing.people.resetDone", { name: p.name })); }
      catch (e) { showError(e, out); }
      reset.disabled = false;
    });
    return { p, b, va, reset };
  });
  return foldCard(t("testing.people.heading"), false, h("div", { html: md("testing.people.help", { view: t("testing.people.actAs") }) }),
    table([
      { label: t("portal.home.profile.name"), sort: (r) => r.p.name, cell: (r) => h("span", { "data-data": "" }, r.p.name) },
      { label: t("portal.roles.label"), sort: (r) => (r.p.intranet_roles || []).join(", "), cell: (r) => h("span", { "data-data": "" }, (r.p.intranet_roles || []).join(", ") || t("testing.people.noRoles")) },
      { label: "", cell: (r) => h("span", { class: "btn-row" }, r.b, r.va, r.reset) },
    ], rows, { caption: t("testing.people.heading"), empty: t("testing.people.none") }), out);
}

/* Real copies: each caught email also sent to one designated test recipient, through the test Mail
 * Transport (netlify/lib/testing.mjs › copyForReal). The server makes none until all three are ready. */
function copiesCard(st, rerender) {
  const c = st.copies;
  const out = h("div", { "aria-live": "polite" });
  const check = (ok, key) => h("li", {}, h("span", { class: `badge ${ok ? "badge-ok" : "badge-warn"}` }, t(ok ? "testing.copies.ready.yes" : "testing.copies.ready.no")), " ", t(key));
  const ready = c.testTransport && c.env && !c.paused;
  const parts = [h("div", { html: md("testing.copies.help") }),
    h("ul", { class: "plain-list" }, check(c.testTransport, "testing.copies.ready.transport"), check(c.env, "testing.copies.ready.env"), check(!c.paused, "testing.copies.ready.mode")),
    ready ? null : h("div", { class: "alert alert-info", html: md("testing.copies.notReady") })];
  if (!c.recipients.length) { const sec = section(t("testing.copies.heading"), ...parts, h("div", { class: "alert alert-info", html: md("testing.copies.noRecipients") })); sec.dataset.setting = "testing.mail_copies_to"; return sec; }
  const select = h("select", { id: "testing-copies-to", class: "select-fit" },
    h("option", { value: "" }, t("testing.copies.none")),
    ...c.recipients.map((r) => h("option", { value: r.key, selected: r.key === c.to }, `${r.label} — ${r.email}`)));
  const save = h("button", { type: "button", class: "btn btn-primary" }, t("testing.copies.save"));
  save.addEventListener("click", async () => {
    save.disabled = true;
    try { await call("testing.copies", { to: select.value }); announce(t("portal.saved")); rerender(); }
    catch (e) { showError(e, out); save.disabled = false; }
  });
  const sec = section(t("testing.copies.heading"), ...parts, field("testing-copies-to", t("testing.copies.to"), select),
    h("div", { class: "btn-row btn-row-end" }, save),
    h("p", { class: "small muted" }, t("testing.copies.counts", { sent: String(c.sent), queued: String(c.queued) })), out);
  sec.dataset.setting = "testing.mail_copies_to";   // portal.search lands here (?set=testing.mail_copies_to)
  return sec;
}

/* The test mailbox. An email is shown in a sandboxed frame (no scripts, no access to this page);
 * its links open in a new tab, so a private response link from a final email can be followed.
 * Set 4 (N6): the list is paged a page at a time in the same table, and the find box works the
 * Mail Queue's way — trace one email by the ID at its foot, or by its subject (the server
 * narrows the list; "Check for New Emails" and Open work as they always have). */
async function mailCard() {
  const viewer = h("div", { class: "test-mail-viewer" });
  const list = h("div");
  const refresh = h("button", { type: "button", class: "btn btn-small btn-secondary" }, t("testing.mail.refresh"));
  const findBox = h("input", { type: "search", id: "mailbox-find", autocomplete: "off", spellcheck: "false", "aria-describedby": "mailbox-find-help" });
  const findForm = h("form", { role: "search", "aria-label": t("ops.queue.findLabel") });
  findForm.appendChild(findBox);
  const state = { find: "", page: 1, pages: 1 };
  const load = async () => {
    refresh.disabled = true;
    try {
      const r = await call("testing.mailbox", { find: state.find, page: state.page });
      state.pages = r.pages;
      state.page = r.page;
      const parts = [];
      if (state.find && !r.total) parts.push(h("p", { class: "alert alert-error", role: "status" }, t("ops.queue.notFound", { id: state.find })));
      parts.push(table([
        { label: t("testing.mail.when"), sort: (m) => m.captured_at, cell: (m) => whenBrief(m.captured_at) },
        { label: t("testing.mail.kind"), sort: (m) => m.kind, cell: (m) => h("span", { "data-data": "" }, m.kind) },
        { label: t("testing.mail.to"), sort: (m) => m.to_address, cell: (m) => h("span", { "data-data": "" }, m.to_address) },
        { label: t("testing.mail.subject"), sort: (m) => m.subject, cell: (m) => h("span", { "data-data": "" }, m.subject) },
        { label: "", cell: (m) => {
          const b = h("button", { type: "button", class: "btn btn-small btn-secondary", "aria-label": `${t("testing.mail.open")}: ${m.subject}` }, t("testing.mail.open"));
          b.addEventListener("click", () => openMail(m.id, viewer));
          return b;
        } },
      ], r.messages, { caption: t("testing.mail.heading"), empty: t("testing.mail.empty") }));
      if (state.page < state.pages) {
        const older = h("button", { type: "button", class: "btn btn-secondary btn-small" }, t("ops.audit.next"));
        older.addEventListener("click", async () => { state.page += 1; await load(); });
        parts.push(h("p", {}, older));
      }
      clear(list).append(...parts);
    } catch (e) { showError(e, list); }
    finally { refresh.disabled = false; }
  };
  findForm.addEventListener("submit", async (e) => { e.preventDefault(); state.find = findBox.value.trim(); state.page = 1; await load(); });
  refresh.addEventListener("click", async () => { state.page = 1; await load(); });
  await load();
  const card = foldCard(t("testing.mail.heading"), false, h("div", { class: "btn-row" }, refresh),
    listBar({ form: findForm, search: findBox, searchLabel: t("ops.queue.findLabel") }),
    h("p", { class: "visually-hidden", id: "mailbox-find-help" }, t("ops.queue.findHelp", { label: t("portal.receipt.idLabel") })),
    list, viewer);
  card.dataset.mailbox = "";
  return card;
}

async function openMail(id, viewer) {
  try {
    const { message: m } = await call("testing.mail", { id });
    // <base target="_blank">: every link in the email opens a new tab (the sandbox allows that, nothing else).
    const html = /<head[^>]*>/i.test(m.html) ? m.html.replace(/<head([^>]*)>/i, '<head$1><base target="_blank">') : `<base target="_blank">${m.html}`;
    const frame = h("iframe", { title: t("testing.mail.frame"), sandbox: "allow-popups allow-popups-to-escape-sandbox", srcdoc: html, class: "test-mail-frame" });
    viewer.replaceChildren(h("h3", { "data-data": "" }, m.subject), h("p", { class: "small muted" }, h("span", {}, `${t("testing.mail.to")}: `), h("span", { "data-data": "" }, m.to_address)),
      h("div", { class: "email-frame-wrap" }, frame));
    viewer.scrollIntoView({ block: "start" });
  } catch (e) { showError(e, viewer); }
}

async function notesCard(rerender) {
  const out = h("div", { "aria-live": "polite" });
  const r = await call("testing.notes");
  const open = r.notes.filter((n) => n.status === "open");
  const copy = h("button", { type: "button", class: "btn btn-small btn-secondary", disabled: !open.length }, t("testing.notes.copy"));
  copy.addEventListener("click", async () => {
    const text = open.map((n) => `• ${n.page}${n.view ? ` (${n.view})` : ""} — ${n.author_name}, ${when(n.at)}\n  ${n.body.replace(/\n/g, "\n  ")}`).join("\n\n");
    try { await navigator.clipboard.writeText(text); out.replaceChildren(notice(t("testing.notes.copied"))); }
    catch { out.replaceChildren(h("textarea", { rows: 10, readonly: true, class: "notes-copy" }, text)); out.firstChild.select(); }
  });
  const toggle = (n) => {
    const b = h("button", { type: "button", class: "btn btn-small btn-secondary" }, n.status === "open" ? t("testing.notes.done") : t("testing.notes.reopen"));
    b.addEventListener("click", async () => {
      b.disabled = true;
      try { await call("testing.noteStatus", { id: n.id, status: n.status === "open" ? "done" : "open" }); announce(t("portal.saved")); rerender(); }
      catch (e) { showError(e, out); b.disabled = false; }
    });
    return b;
  };
  return foldCard(t("testing.notes.heading"), false, h("div", { html: md("testing.notes.help", { button: midSentence(t("testing.note.button")) }) }), h("div", { class: "btn-row" }, copy), out,
    table([
      { label: t("testing.notes.when"), sort: (n) => n.at, cell: (n) => whenBrief(n.at) },
      { label: t("testing.notes.by"), sort: (n) => n.author_name, cell: (n) => h("span", { "data-data": "" }, n.author_name) },
      { label: t("testing.notes.page"), sort: (n) => `${n.page}${n.view ? ` · ${n.view}` : ""}`, cell: (n) => h("span", { "data-data": "" }, `${n.page}${n.view ? ` · ${n.view}` : ""}`) },
      { label: t("testing.note.label"), cell: (n) => h("p", { class: "prewrap", "data-data": "" }, n.body) },
      { label: "", cell: (n) => h("span", {}, h("span", { class: `badge ${n.status === "done" ? "badge-ok" : ""}` }, t(`testing.notes.status.${n.status}`)), " ", toggle(n)) },
    ], r.notes, { caption: t("testing.notes.heading"), empty: t("testing.notes.empty") }));
}

export async function testingSections(ctx, params = new URLSearchParams()) {
  const rerender = () => ctx.navigate(`/ops/testing?r=${Date.now()}`);
  const { status: st, people } = await call("testing.status");
  if (!st.allowed) return [h("div", { html: md("testing.intro") }), h("div", { class: "alert alert-info", html: md("testing.notAllowed") }), await notesCard(rerender)];
  const parts = [h("div", { html: md("testing.intro") }), switchCard(ctx, st, rerender)];
  if (st.on) parts.push(...catalogueCard(ctx, rerender, params.get("guide")), tryCard(), peopleCard(ctx, people), await mailCard(), copiesCard(st, rerender));
  parts.push(await notesCard(rerender));
  // A search result named the copies setting (?set=): the shared landing (ui.js › landOnSetting)
  // brings its card into view and focuses the choice. The card is only on the page while testing
  // is on, so a search can land at the top without it.
  landOnSetting(params.get("set"));
  return parts;
}

export const routes = [
  { pattern: /^\/testing$/, render:ctx=>ctx.navigate("/ops/testing"), caps: ["testing.manage"] },
];
