import { loadingState } from "../lib/loading.js";
/* Operations › Roles & Permissions › Find a permission problem. Three ways in: check one person (why they
 * can or can't do something, and what fixes it), who can do one thing, and what SPILL has refused lately.
 * The answers come from netlify/lib/access.mjs, which reads them off the function every request uses. A
 * fix is the screen that already makes that change (confirming a role, the change wizard filled in, the
 * membership record) or what to change on the intranet; the server checks each again. Nothing here reads
 * a SPILL or a SPILLer. Where you are is kept in the address (#/ops/roles?find=…&person=…&cap=…), so a
 * link or a reload comes back to the same answer. */

import { call } from "../lib/api.js";
import { h, clear, t, md, section, table, when, whenShort, notice, showError, field, announce } from "./ui.js";
import { roleName, capName, lockText, shown, changeRole, decideRole } from "./permissions.js";
import { remembered } from "./choices.js";

const VIEWS = ["person", "who", "refused"];
// Problems are listed account first, then each role, then a supporter's activation.
const ORDER = ["inactive", "removed", "label", "waiting", "declined", "taken", "not_activated", "year"];
const LABEL_TONE = { on: "badge-ok", partly: "badge-warn", waiting: "badge-warn", declined: "badge-danger", off: "badge-warn", generic: "badge-warn", unknown: "" };
const time = (iso) => Date.parse(iso) || 0;
// An address in a narrow column breaks after the @, never mid-word.
const address = (email) => { const at = String(email || "").indexOf("@"); return at < 0 ? email : [email.slice(0, at + 1), h("wbr"), email.slice(at + 1)]; };

const fill = (el, ...kids) => {
  clear(el);
  for (const k of kids.flat(Infinity)) if (k !== null && k !== undefined && k !== false) el.appendChild(k instanceof Node ? k : document.createTextNode(String(k)));
  return el;
};

/* What the section needs before it draws, fetched beside the rest of the tab. A failure is shown inside
 * the section, never instead of the page. */
export async function loadFind(params) {
  const view = VIEWS.includes(params.get("find")) ? params.get("find") : "person";
  const personId = params.get("person") || "";
  const cap = params.get("cap") || "";
  const soft = (p) => p.catch((error) => ({ error }));
  const [refusals, person, who] = await Promise.all([
    soft(call("ops.permissions.refusals")),
    view === "person" && personId ? soft(call("ops.permissions.person", { personId })) : null,
    view === "who" && cap ? soft(call("ops.permissions.who", { cap })) : null,
  ]);
  return { view, personId, cap, refusals, person, who };
}

/* `r` is the ops.permissions answer (roles, catalog, labels, the roles this viewer confirms); `loaded` is loadFind's. */
export function findSection(ctx, params, r, loaded) {
  const st = {
    view: loaded.view, personId: loaded.personId, cap: loaded.cap,
    explanation: loaded.person && !loaded.person.error ? loaded.person.explanation : null,
    personError: loaded.person && loaded.person.error ? loaded.person.error : null,
    who: loaded.who && !loaded.who.error ? loaded.who : null,
    whoError: loaded.who && loaded.who.error ? loaded.who.error : null,
    focusPerson: false,
  };
  const refused = loaded.refusals && !loaded.refusals.error ? loaded.refusals : { refusals: [], days: 30, error: loaded.refusals && loaded.refusals.error };
  // The two lists' own filters and sorts are remembered (choices.js): they open as they were left.
  const whoChoices = remembered(ctx, "find-who");
  const refusedChoices = remembered(ctx, "find-refused");
  const byRole = Object.fromEntries(r.roles.map((x) => [x.role, x]));
  const masterOnly = new Set(((r.groups.find((g) => g.id === "master") || {}).caps || []).map((c) => c.cap));
  const secret = new Set(r.groups.flatMap((g) => g.caps.filter((c) => c.confidential).map((c) => c.cap)));
  const place = new Map(r.groups.flatMap((g) => g.caps.map((c) => c.cap)).map((c, i) => [c, i]));   // the table's order
  const rows = mergeRefusals(refused.refusals || []);
  const still = rows.filter((x) => x.canNow === false).length;
  const msg = h("div", { "aria-live": "polite" },
    params.get("done") === "saved" ? notice(t("ops.find.saved")) : params.get("done") === "confirmed" ? notice(t("ops.find.confirmed")) : null);

  /* ---- where you are, kept in the address ---- */
  const pathFor = () => {
    const q = new URLSearchParams({ find: st.view });
    if (st.view === "person" && st.personId) q.set("person", st.personId);
    if (st.view !== "refused" && st.cap) q.set("cap", st.cap);
    return `/ops/roles?${q}`;
  };
  const remember = () => { const hash = `#${pathFor()}`; if (location.hash !== hash) history.replaceState(history.state, "", hash); };

  /* ---- words shared by the three views ---- */
  const orList = (names) => names.join(` ${t("ops.find.or")} `);
  // A confirmed Associate Director, or a master admin, confirms every role (the server says which roles this viewer can).
  const canConfirm = (role) => (r.youConfirm || []).includes(role);
  const changeText = (c) => t("ops.find.via.change", { n: String(c.version), name: c.by || "—", at: when(c.at), reason: c.reason || "—" });
  const viaText = (v) => (v.kind === "role" ? t("ops.find.via.role", { role: roleName(v.role) })
    : v.kind === "added" ? t("ops.find.via.added", { role: roleName(v.role) })
    : t(`ops.find.via.${v.kind}`));   // master, live, practice
  const viaChip = (v) => h("span", { class: `badge find-chip${v.kind === "added" ? " badge-accent" : ""}` },
    v.kind === "role" ? roleName(v.role)
      : v.kind === "added" ? [roleName(v.role), " (", t("ops.perm.cell.added"), ")"]
      : t(`ops.find.via.short.${v.kind}`));
  const whyText = (b) => (b.kind === "waiting" ? t("ops.find.why.waiting", { role: roleName(b.role) })
    : b.kind === "declined" ? t("ops.find.why.declined", { role: roleName(b.role), name: (b.decision && b.decision.by) || "—", at: b.decision ? when(b.decision.at) : "—" })
    : b.kind === "taken" ? t("ops.find.why.taken", { role: roleName(b.role) })
    : b.kind === "label" ? t("ops.find.why.label", { label: b.label })
    : t(`ops.find.why.${b.kind}`));   // master_only, inactive, removed, no_role, not_activated, year
  const whyMore = (b) => (b.kind === "taken" && b.change ? changeText(b.change)
    : b.kind === "declined" && b.decision && b.decision.note ? t("ops.find.label.note", { note: b.decision.note })
    : b.kind === "not_activated" ? (b.recordStatus ? t("ops.find.live.record", { status: b.recordStatus }) : t("ops.find.live.noRecord"))
    : b.kind === "year" ? (b.yearStatus ? t("ops.find.live.year", { status: b.yearStatus }) : t("ops.find.live.noYear"))
    : "");
  const capPicker = (id, current, first) => h("select", { id }, h("option", { value: "" }, first),
    r.groups.map((g) => h("optgroup", { label: t(`ops.perm.group.${g.id}`) },
      g.caps.map(({ cap }) => h("option", { value: cap, selected: cap === current }, capName(cap))))));
  const button = (label, onclick, kind = "btn-primary") => h("button", { type: "button", class: `btn ${kind} btn-small`, onclick }, label);
  const personCell = (p, cap) => [
    h("button", { type: "button", class: "btn-link find-person-link", onclick: () => checkPerson(p.id, cap) }, h("span", { "data-data": "" }, p.name)),
    h("br"), h("span", { class: "muted small", "data-data": "" }, address(p.email))];
  const checkPerson = (id, cap) => {
    Object.assign(st, { personId: id, cap: cap || "", explanation: null, personError: null, focusPerson: true });
    show("person");
  };

  /* The change wizard, filled in, coming back here with the answer once it is saved. */
  const fixRole = (role, caps) => changeRole(ctx, r, shown(r.groups), {
    role, add: caps,
    intro: () => t("ops.find.fix.wizardIntro", { what: caps.map(capName).join(", "), role: roleName(role) }),
    done: () => ctx.navigate(`${pathFor()}&done=saved`),
  });

  /* What fixes one problem, and who can: a button when it's this viewer, otherwise who to ask. */
  function fixFor(e, b, caps) {
    const box = h("div", { class: "find-fix" });
    const say = (text) => box.appendChild(h("p", {}, text));
    switch (b.kind) {
      case "inactive": case "removed": say(t("ops.find.fix.intranet")); break;
      case "waiting":
        if (e.person.id === ctx.me.person.id) say(t("ops.find.fix.self"));
        else if (canConfirm(b.role)) {
          box.appendChild(h("div", { class: "btn-row" }, button(t("ops.find.fix.confirm", { role: roleName(b.role), name: e.person.name }),
            () => decideRole(ctx, { person_id: e.person.id, role: b.role, name: e.person.name }, "confirm", msg, () => ctx.navigate(`${pathFor()}&done=confirmed`)))));
        } else say(t("ops.find.fix.ask", { role: roleName(b.role) }));
        break;
      case "declined": say(t("ops.find.fix.declined", { label: r.labelFor[b.role] })); break;
      case "taken":
        if (r.canEdit) box.appendChild(h("div", { class: "btn-row" }, button(t("ops.find.fix.putBack", { role: roleName(b.role) }), () => fixRole(b.role, caps))));
        else say(t("ops.find.fix.askMaster"));
        break;
      case "no_role":
        if (!b.giving.length) say(t("ops.find.fix.noRole"));
        // A confidential permission also waits for their confirmation in the role.
        else box.appendChild(h("ul", { class: "find-fix-list" }, b.giving.map((role) => h("li", {}, caps.some((c) => secret.has(c))
          ? t("ops.find.fix.labelConfirm", { label: r.labelFor[role] })
          : t("ops.find.fix.label", { label: r.labelFor[role] })))));
        if (b.addable.length && r.canEdit) {
          box.appendChild(h("div", { class: "btn-row" }, b.addable.map((role) => button(t("ops.find.fix.addTo", { role: roleName(role), n: String(byRole[role].holders) }),
            () => fixRole(role, caps), "btn-secondary"))));
        } else if (b.addable.length) say(t("ops.find.fix.askAdd", { roles: b.addable.map(roleName).join(", ") }));
        for (const x of b.refused) box.appendChild(h("p", { class: "muted small" }, t("ops.find.fix.cantAdd", { role: roleName(x.role), why: lockText(x.reason) })));
        break;
      case "not_activated": case "year":
        if (ctx.can("membership.read")) box.appendChild(h("p", {}, h("a", { href: `#/membership/${e.person.id}` }, t("ops.find.fix.membership"))));
        else say(t("ops.find.fix.askMembership"));
        break;
      case "label": say(t("ops.find.fix.useLabel", { labels: Object.values(r.labelFor).map((x) => `“${x}”`).join(", ") })); break;
      default: return null;   // master_only: nothing to fix
    }
    return box;
  }

  function problemItem(e, b, caps, holds) {
    const more = whyMore(b);
    return h("li", { class: `find-problem is-${b.kind}` },
      h("p", { class: "find-problem-what" }, h("strong", {}, whyText(b)), more ? [" ", h("span", { class: "muted" }, more)] : null),
      fixFor(e, b, caps),
      holds && caps.length ? h("details", { class: "find-holds" }, h("summary", {}, t("ops.find.problems.holds", { n: String(caps.length) })),
        h("ul", {}, caps.map((c) => h("li", {}, capName(c))))) : null);
  }

  /* Everything one of their labels is meant to give and doesn't, grouped by what is in the way. */
  function problemsOf(e) {
    const by = new Map();
    for (const [cap, x] of Object.entries(e.caps)) {
      if (x.has || !x.near) continue;
      for (const b of x.why) {
        if (b.kind === "no_role" || b.kind === "master_only") continue;
        const key = `${b.kind}:${b.role || ""}`;
        if (!by.has(key)) by.set(key, { b, caps: [] });
        by.get(key).caps.push(cap);
      }
    }
    for (const l of e.labels) if (l.state === "generic" || l.state === "unknown") by.set(`label:${l.label}`, { b: { kind: "label", label: l.label }, caps: [] });
    for (const x of by.values()) x.caps.sort((a, b) => (place.get(a) ?? 999) - (place.get(b) ?? 999));
    return [...by.values()].sort((a, b) => ORDER.indexOf(a.b.kind) - ORDER.indexOf(b.b.kind));
  }

  /* ---- check a person ---- */
  function personView() {
    const input = h("input", { type: "search", autocomplete: "off", spellcheck: "false" });
    const found = h("div", { class: "find-found", "aria-live": "polite" });
    const results = h("ul", { class: "find-results" });
    const out = h("div", { class: "find-person" });
    let timer = null;
    let asked = 0;
    const search = async () => {
      const q = input.value.trim();
      const mine = ++asked;
      if (q.length < 2) { clear(results); clear(found); return; }
      try {
        const res = await call("ops.permissions.find", { q });
        if (mine !== asked) return;
        fill(results, res.people.map((p) => h("li", {}, h("button", { type: "button", class: "find-result", onclick: () => pick(p.id) },
          h("span", { class: "find-result-name", "data-data": "" }, p.name),
          h("span", { class: "find-result-email", "data-data": "" }, address(p.email)),
          p.labels.length ? h("span", { class: "find-result-labels", "data-data": "" }, p.labels.join(" · ")) : null,
          p.active ? null : h("span", { class: "badge badge-warn" }, t("ops.find.person.notActive"))))));
        fill(found, h("p", { class: "help" }, res.people.length ? t("ops.find.person.results", { n: String(res.people.length) }) : t("ops.find.person.none")));
      } catch (err) { if (mine === asked) showError(err, found); }
    };
    input.addEventListener("input", () => { clearTimeout(timer); timer = setTimeout(search, 250); });
    // Enter looks straight away, and opens the only match.
    input.addEventListener("keydown", async (ev) => {
      if (ev.key !== "Enter") return;
      ev.preventDefault();
      clearTimeout(timer);
      await search();
      const one = results.querySelectorAll("button.find-result");
      if (one.length === 1) one[0].click();
    });
    const load = async (focus) => {
      fill(out, loadingState(t("portal.loading")));
      try { st.explanation = (await call("ops.permissions.person", { personId: st.personId })).explanation; } catch (err) { st.explanation = null; showError(err, out); return; }
      drawPerson(out);
      const head = out.querySelector(".find-name");
      if (focus && head) head.focus();
    };
    const pick = (id) => {
      Object.assign(st, { personId: id, explanation: null });
      remember();
      input.value = "";
      clear(results);
      clear(found);
      load(true);
    };
    if (st.personError) { showError(st.personError, out); st.personError = null; }
    else if (st.personId && st.explanation && st.explanation.person.id === st.personId) drawPerson(out);
    else if (st.personId) { load(st.focusPerson); st.focusPerson = false; }
    return [field("find-q", t("ops.find.person.search"), input, t("ops.find.person.searchHelp")), found, results, out];
  }

  function drawPerson(out) {
    const e = st.explanation;
    const sel = capPicker("find-cap", st.cap, t("ops.find.cap.all"));
    const detail = h("div", { class: "find-detail" });
    const draw = (focus) => {
      fill(detail, st.cap && e.caps[st.cap] ? verdict(e, st.cap) : overview(e, choose));
      const v = detail.querySelector(".find-verdict");
      if (focus && v) v.focus();
      else if (v) announce(v.textContent);
    };
    const choose = (cap) => { st.cap = cap; sel.value = cap; remember(); draw(true); };
    sel.addEventListener("change", () => { st.cap = sel.value; remember(); draw(false); });
    fill(out,
      h("h3", { class: "find-name plain-head", tabindex: "-1" }, h("span", { "data-data": "" }, e.person.name)),
      h("p", { class: "find-account" }, h("span", { class: "find-email", "data-data": "" }, e.person.email),
        h("span", { class: `badge ${e.person.active ? "badge-ok" : "badge-warn"}` }, e.person.active ? t("ops.find.account.active") : t("ops.find.account.inactive")),
        e.person.removed ? h("span", { class: "badge badge-danger" }, t("ops.find.account.removed")) : null),
      labelsBlock(e),
      e.live ? liveBlock(e.live) : null,
      field("find-cap", t("ops.find.cap.label"), sel),
      detail);
    fill(detail, st.cap && e.caps[st.cap] ? verdict(e, st.cap) : overview(e, choose));
  }

  /* Each intranet role and what SPILL makes of it. A role with confidential permissions says whether they're
     confirmed; while they wait (or were declined) the rest of the role still applies: "partly". */
  function labelsBlock(e) {
    const more = (l) => {
      const d = l.decision;
      const out = [];
      if (l.confirm === "confirmed" && d) out.push(t("ops.find.label.confirmedBy", { name: d.by || "—", at: when(d.at) }));
      if (l.confirm === "waiting" && l.state !== "off") out.push(t("ops.find.label.confirmer"));
      if (l.confirm === "declined" && d) out.push(t("ops.find.label.declinedBy", { name: d.by || "—", at: when(d.at) }));
      if (l.confirm === "declined" && d && d.note) out.push(t("ops.find.label.note", { note: d.note }));
      if (l.state === "off") out.push(t("ops.find.label.inactive"));
      if (l.state === "generic") out.push(t("ops.find.label.full", { example: r.labelFor.response_coordinator }));
      return out.flatMap((x, i) => (i ? [" ", x] : [x]));
    };
    return h("div", { class: "find-block" }, h("h4", { class: "plain-head" }, t("ops.find.labels.heading")),
      e.labels.length
        ? h("ul", { class: "find-labels" }, e.labels.map((l) => h("li", {},
          h("span", { class: `badge ${LABEL_TONE[l.state] || ""}` }, t(`ops.find.label.state.${l.state}`)),
          h("strong", { "data-data": "" }, l.label),
          h("span", { class: "find-label-more" }, more(l)))))
        : h("p", {}, t("ops.find.labels.none")),
      h("p", { class: "help" }, t("ops.find.labels.help")));
  }

  const liveBlock = (L) => h("div", { class: "find-block" }, h("h4", { class: "plain-head" }, t("ops.find.live.heading")),
    h("p", { class: "find-live" }, h("span", { class: `badge ${L.on ? "badge-ok" : "badge-warn"}` }, L.on ? t("ops.find.live.on") : t("ops.find.live.off")),
      h("span", {}, L.recordStatus ? t("ops.find.live.record", { status: L.recordStatus }) : t("ops.find.live.noRecord")),
      h("span", {}, L.yearStatus ? t("ops.find.live.year", { status: L.yearStatus }) : t("ops.find.live.noYear"))));

  /* One permission for one person: yes and where from, or no and everything in the way. */
  function verdict(e, cap) {
    const x = e.caps[cap];
    const head = h("p", { class: `alert ${x.has ? "alert-success" : "alert-warn"} find-verdict`, tabindex: "-1" },
      t(x.has ? "ops.find.can" : "ops.find.cannot", { name: e.person.name, what: capName(cap) }));
    const others = h("div", { class: "btn-row" }, button(t("ops.find.whoElse"), () => { st.cap = cap; st.who = null; show("who"); }, "btn-secondary"));
    if (x.has) {
      return [head, h("p", { class: "find-sub" }, t("ops.find.because")),
        h("ul", { class: "find-via" }, x.via.map((v) => h("li", {}, viaText(v), v.change ? [h("br"), h("span", { class: "muted small" }, changeText(v.change))] : null))),
        others];
    }
    return [head, h("p", { class: "find-sub" }, t("ops.find.inTheWay")),
      h("ul", { class: "find-problems" }, x.why.map((b) => problemItem(e, b, [cap], false))),
      others];
  }

  /* No permission chosen: the problems first, then what they can and can't do. */
  function overview(e, choose) {
    const items = problemsOf(e);
    const groups = r.groups.map((g) => ({ id: g.id,
      has: g.caps.map((c) => c.cap).filter((c) => e.caps[c] && e.caps[c].has),
      not: g.caps.map((c) => c.cap).filter((c) => e.caps[c] && !e.caps[c].has) }));
    const nCan = groups.reduce((n, g) => n + g.has.length, 0);
    const nNot = groups.reduce((n, g) => n + g.not.length, 0);
    return [
      h("h4", { class: "plain-head" }, t("ops.find.problems.heading")),
      items.length ? h("ul", { class: "find-problems" }, items.map((x) => problemItem(e, x.b, x.caps, true)))
        : h("p", { class: "alert alert-success" }, e.labels.some((l) => l.role) ? t("ops.find.problems.none") : t("ops.find.problems.noLabels")),
      h("details", { class: "find-list", open: true }, h("summary", {}, t("ops.find.cando.heading", { n: String(nCan) })),
        nCan ? groups.filter((g) => g.has.length).map((g) => h("div", { class: "find-group" }, h("h5", {}, t(`ops.perm.group.${g.id}`)),
          h("ul", {}, g.has.map((c) => h("li", {}, capName(c), " ", e.caps[c].via.map(viaChip))))))
          : h("p", {}, t("ops.find.cando.none"))),
      nNot ? h("details", { class: "find-list" }, h("summary", {}, t("ops.find.cannot.heading", { n: String(nNot) })),
        groups.filter((g) => g.not.length).map((g) => h("div", { class: "find-group" }, h("h5", {}, t(`ops.perm.group.${g.id}`)),
          h("ul", {}, g.not.map((c) => h("li", {}, h("button", { type: "button", class: "btn-link", onclick: () => choose(c) }, capName(c)))))))) : null,
    ];
  }

  /* ---- who can do this? ---- */
  function whoView() {
    const sel = capPicker("find-who", st.cap, t("ops.find.who.pick"));
    const out = h("div", { class: "find-who" });
    let asked = 0;
    const load = async () => {
      const cap = st.cap;
      const mine = ++asked;
      if (!cap) { clear(out); return; }
      if (st.who && st.who.cap === cap) { drawWho(out, st.who); return; }
      fill(out, loadingState(t("portal.loading")));
      try {
        const w = await call("ops.permissions.who", { cap });
        if (mine !== asked) return;
        st.who = w;
        drawWho(out, w);
      } catch (err) { if (mine === asked) showError(err, out); }
    };
    sel.addEventListener("change", () => { st.cap = sel.value; remember(); load(); });
    if (st.whoError) { showError(st.whoError, out); st.whoError = null; } else load();
    return [field("find-who", t("ops.find.who.label"), sel), out];
  }

  function drawWho(out, w) {
    const roles = w.roles.filter((x) => x.gives || x.standard || x.live);
    const note = (x) => (x.live ? t("ops.perm.cell.live") : x.gives && !x.standard ? t("ops.perm.cell.added") : !x.gives ? t("ops.perm.cell.removed") : null);
    const through = (x) => { const v = x.via[0]; return v ? (v.role ? roleName(v.role) : viaText(v)) : ""; };
    const savedWho = whoChoices.get() || {};
    const filter = h("input", { type: "search", autocomplete: "off", spellcheck: "false", value: savedWho.q || "" });
    const sort = h("select", {}, ["name", "role"].map((v) => h("option", { value: v, selected: v === savedWho.sort }, t(`ops.find.who.sort.${v}`))));
    const can = h("div", {});
    const drawCan = () => {
      whoChoices.set({ q: filter.value.trim(), sort: sort.value });
      const q = filter.value.trim().toLowerCase();
      const list = w.can.filter((x) => !q || `${x.person.name} ${x.person.email}`.toLowerCase().includes(q))
        .sort((a, b) => (sort.value === "role" ? through(a).localeCompare(through(b)) : 0) || a.person.name.localeCompare(b.person.name));
      fill(can, table([
        { label: t("ops.find.who.col.person"), sort: (x) => x.person.name, cell: (x) => personCell(x.person, w.cap) },
        { label: t("ops.find.who.col.through"), cell: (x) => x.via.map(viaChip) },
      ], list, { caption: t("ops.find.who.can", { n: String(list.length) }), empty: t("ops.find.noMatch") }));
    };
    filter.addEventListener("input", drawCan);
    sort.addEventListener("change", drawCan);
    drawCan();
    fill(out,
      h("h4", { class: "plain-head" }, t("ops.find.who.roles")),
      roles.length ? h("ul", { class: "find-roles" }, roles.map((x) => h("li", { class: x.gives || x.live ? "is-yes" : "is-no" },
        h("span", { class: "find-mark", "aria-hidden": "true" }, x.gives ? (x.standard ? "✓" : "✓+") : x.live ? "✓" : "✗"), " ", roleName(x.role),
        note(x) ? [" ", h("span", { class: "muted small" }, note(x))] : null)))
        : h("p", {}, t("ops.find.who.rolesNone")),
      w.master ? h("p", { class: "help" }, roles.some((x) => x.gives || x.live) ? t("ops.find.who.master") : t("ops.find.who.masterOnly")) : null,
      h("h4", { class: "plain-head" }, t("ops.find.who.can", { n: String(w.can.length) })),
      w.can.length
        ? [w.can.length > 6 ? h("div", { class: "filter-bar" }, field("find-who-q", t("ops.find.who.filter"), filter), field("find-who-sort", t("ops.find.who.sort"), sort)) : null, can]
        : h("p", { class: "alert alert-warn" }, t("ops.find.who.canNone")),
      w.nearly.length ? [
        h("h4", { class: "plain-head" }, t("ops.find.who.nearly", { n: String(w.nearly.length) })),
        h("p", { class: "help" }, t("ops.find.who.nearlyHelp")),
        table([
          { label: t("ops.find.who.col.person"), sort: (x) => x.person.name, cell: (x) => personCell(x.person, w.cap) },
          { label: t("ops.find.who.col.inTheWay"), cell: (x) => h("ul", { class: "find-why-short" }, x.why.map((b) => h("li", {}, whyText(b)))) },
        ], w.nearly, { caption: t("ops.find.who.nearly", { n: String(w.nearly.length) }) }),
      ] : null);
  }

  /* ---- refused recently ---- */
  function refusedView() {
    const days = String(refused.days || 30);
    const help = h("div", { class: "help", html: md("ops.find.refused.help", { days }) });
    if (refused.error) { const box = h("div", {}); showError(refused.error, box); return [help, box]; }
    if (!rows.length) return [help, h("p", { class: "alert alert-success" }, t("ops.find.refused.none", { days }))];
    // The permission to check them for: one a role could give, not a master admin's own.
    const best = (needs) => needs.find((c) => !masterOnly.has(c)) || needs[0] || "";
    // Up to three permissions by name (any the filter matched first, so a match is never hidden), then how
    // many more; a page turned away in the browser says which.
    let q = "";
    const tried = (x) => {
      const or = ` ${t("ops.find.or")} `;
      const hits = q ? x.needs.filter((c) => capName(c).toLowerCase().includes(q)) : [];
      const first = [...hits, ...x.needs.filter((c) => !hits.includes(c))].slice(0, Math.max(3, hits.length));
      return [first.flatMap((c, i) => (i ? [or, capName(c)] : [capName(c)])),
        x.needs.length > first.length ? [or, t("ops.find.more", { n: String(x.needs.length - first.length) })] : null,
        x.pages.length ? [h("br"), h("span", { class: "muted small" }, t("ops.find.refused.page", { page: x.pages.map((pg) => `#${pg}`).join(", ") }))] : null];
    };
    const SORTS = {
      recent: (a, b) => time(b.lastAt) - time(a.lastAt),
      often: (a, b) => b.times - a.times || time(b.lastAt) - time(a.lastAt),
      person: (a, b) => a.person.name.localeCompare(b.person.name) || time(b.lastAt) - time(a.lastAt),
      what: (a, b) => capName(best(a.needs)).localeCompare(capName(best(b.needs))) || time(b.lastAt) - time(a.lastAt),
    };
    const savedRefused = refusedChoices.get() || {};
    const filter = h("input", { type: "search", autocomplete: "off", spellcheck: "false", value: savedRefused.q || "" });
    const sort = h("select", {}, Object.keys(SORTS).map((v) => h("option", { value: v, selected: v === savedRefused.sort }, t(`ops.find.refused.sort.${v}`))));
    const hide = h("input", { type: "checkbox", id: "find-hide-fixed", checked: savedRefused.hide || undefined });
    const count = h("p", { class: "help", "aria-live": "polite" });
    const box = h("div", {});
    const columns = [
      { label: t("ops.find.refused.col.person"), sort: (x) => x.person.name, cell: (x) => (x.canNow === null
        ? [h("span", { "data-data": "" }, x.person.name), h("br"), h("span", { class: "muted small" }, t("ops.find.refused.master"))]
        : personCell(x.person, best(x.needs))) },
      { label: t("ops.find.refused.col.what"), cell: (x) => tried(x) },
      { label: t("ops.find.refused.col.now"), sort: (x) => (x.canNow === true ? t("ops.find.refused.fixed") : x.canNow === false ? t("ops.find.refused.still") : ""), cell: (x) => (x.canNow === true ? h("span", { class: "badge badge-ok" }, t("ops.find.refused.fixed"))
        : x.canNow === false ? h("span", { class: "badge badge-warn" }, t("ops.find.refused.still")) : "—") },
      { label: t("ops.find.refused.col.times"), sort: (x) => x.times, cell: (x) => String(x.times) },
      { label: t("ops.find.refused.col.last"), sort: (x) => x.lastAt, cell: (x) => whenShort(x.lastAt) },
    ];
    const draw = () => {
      refusedChoices.set({ q: filter.value.trim(), sort: sort.value, hide: hide.checked });
      q = filter.value.trim().toLowerCase();
      const list = rows.filter((x) => (!hide.checked || x.canNow !== true)
        && (!q || [x.person.name, x.person.email, ...x.needs.map(capName)].join(" ").toLowerCase().includes(q))).sort(SORTS[sort.value]);
      count.textContent = t("ops.find.refused.showing", { n: String(list.length), total: String(rows.length) });
      fill(box, table(columns, list, { caption: t("ops.find.view.refused"), empty: t("ops.find.noMatch") }));
    };
    filter.addEventListener("input", draw);
    sort.addEventListener("change", draw);
    hide.addEventListener("change", draw);
    draw();
    return [help,
      h("div", { class: "filter-bar find-filters" },
        field("find-refused-q", t("ops.find.refused.filter"), filter),
        field("find-refused-sort", t("ops.find.refused.sort"), sort),
        h("label", { class: "check", for: hide.id }, hide, h("span", {}, t("ops.find.refused.hideFixed")))),
      count, box];
  }

  /* ---- the three views, one at a time ---- */
  const panel = h("div", { class: "find-panel" });
  const bar = h("div", { class: "segmented segmented-v1 find-views", role: "group", "aria-label": t("ops.find.views") });
  const buttons = {};
  for (const v of VIEWS) {
    buttons[v] = h("button", { type: "button", class: "segmented-btn", "aria-pressed": String(v === st.view), onclick: () => show(v) },
      h("span", {}, t(`ops.find.view.${v}`)),
      v === "refused" && still ? [h("span", { class: "count-pill", "aria-hidden": "true" }, String(still)),
        h("span", { class: "visually-hidden" }, t("ops.find.view.stillRefused", { n: String(still) }))] : null);
    bar.appendChild(buttons[v]);
  }
  const draw = () => fill(panel, { person: personView, who: whoView, refused: refusedView }[st.view]());
  function show(v) {
    st.view = v;
    for (const x of VIEWS) buttons[x].setAttribute("aria-pressed", String(x === v));
    remember();
    draw();
  }
  draw();
  return section(t("ops.find.heading"), msg, bar, panel);
}

/* One row per person and permission: the server counts each action on its own, and several actions can
 * need the same permission. A page turned away in the browser is counted as `page:/the/page`. */
function mergeRefusals(list) {
  const by = new Map();
  for (const x of list) {
    const key = `${x.person.id}|${x.needs.join(",")}`;
    const page = x.action.startsWith("page:") ? x.action.slice(5) : null;
    const y = by.get(key);
    if (!y) { by.set(key, { ...x, pages: page ? [page] : [] }); continue; }
    y.times += x.times;
    if (time(x.lastAt) > time(y.lastAt)) y.lastAt = x.lastAt;
    if (time(x.firstAt) < time(y.firstAt)) y.firstAt = x.firstAt;
    if (page && !y.pages.includes(page)) y.pages.push(page);
  }
  return [...by.values()];
}
