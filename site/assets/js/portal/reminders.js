/* Portal screens: Reminders (#/reminders), a tab of Tools › Mail (mail-tabs.js) beside the mail
 * queue, and the #/held door. The owner, 11, 16 and 20 October 2026.
 *
 *   Reminders  everyone with a step waiting on them, by process (applications, onboarding, SPILL responses) and by
 *              the reminder they would get, each with when they were last reminded. One big button per process sends
 *              everyone in it who needs one; ticked rows can be sent or held as before. Anyone reminded recently, with
 *              an automatic reminder already on its way, or asked less than two hours ago is shown with the reason and
 *              left out (netlify/lib/domain/reminders.mjs). Each person's own page has the same reminder as one button
 *              (reminderButton), and Applicants and People have their process's button (reminderBulk). A SPILL's
 *              reminders are sent only from this page: the Case Queue's button (reminderLink) and each case's
 *              Remind are nudges that land here instead of sending, so the hold rules decide every SPILL
 *              reminder and none can be sent twice.
 *   Held Mail  emails someone chose to hold instead of sending: look at them, then release or discard them.
 *              The list itself is held-view.js, drawn as a fold of the Mail Queue for Operations and as
 *              this page for everyone else (the combine, 3 December 2026); #/held stays because the
 *              morning held-mail email links here.
 *
 * The server decides who needs which reminder, and who may see and release held mail (netlify/lib/domain/
 * reminders.mjs, held-mail.mjs); nothing here is the guard. */

import { call } from "../lib/api.js";
import { h, t, md, page, section, table, whenBrief, whenShort, notice, showError, announce, openDialog, closeDialog, snapshotControls, controlsDirty, askDiscard } from "./ui.js";
import { previewSend, withHold, sentOrHeld } from "./mail-preview.js";
import { callBulkSend } from "./stepup.js";
import { heldView } from "./held-view.js";
import { iconSvg } from "/shared/icons.mjs";
import { sessionWhen } from "/shared/forms.mjs";
import { formatDay } from "/shared/time.mjs";
import { REMIND_CAPS, mailTabs } from "./mail-tabs.js";

export const routes = [
  { pattern: /^\/reminders$/, render: renderReminders, caps: REMIND_CAPS, live: ["people", "cases", "practice", "mail"] },
  // Held Mail opens for any staff member (WF-15): the server narrows the list to what they may
  // see — for most, only what they held themselves. It is a door, not a tab (the combine,
  // 3 December 2026): the view itself is a fold of the Mail Queue (held-view.js), and this
  // address — the one the morning held-mail email links to — lands there for whoever may open
  // the queue, and draws the same view on its own for everyone else.
  { pattern: /^\/held$/, render: renderHeld, caps: ["portal.access"], live: ["mail"] },
];

const typeLabel = (type) => t(`portal.reminders.type.${type}`);
const processLabel = (p) => t(`portal.reminders.process.${p}`);
const linkFor = (x) => (x.who === "applicant" ? `#/applicants/${x.id}` : x.who === "assignment" ? `#/cases/${x.caseId}` : `#/membership/${x.personId || x.id}`);

/* Why someone is left out for now, in a few words, or "". */
export function holdText(x) {
  if (!x.hold) return "";
  if (x.hold === "away") return t("portal.reminders.hold.away", { until: formatDay(x.holdUntil) });
  if (x.hold === "scheduled") return new Date(x.holdAt).getTime() <= Date.now() + 60000 ? t("portal.reminders.hold.waiting") : t("portal.reminders.hold.scheduled", { when: whenBrief(x.holdAt) });
  if (x.hold === "recent") return t("portal.reminders.hold.recent", { until: whenBrief(x.holdUntil) });
  return t("portal.reminders.hold.just_asked", { when: whenBrief(x.holdAt), until: whenBrief(x.holdUntil) });
}

/* What a send did, in one line: queued, held back, skipped. */
function sentLine(go, r) {
  const held = Object.values(r.held || {}).reduce((a, b) => a + b, 0);
  return sentOrHeld(go, r.queued ? t("portal.reminders.sent", { n: String(r.queued) }) : t("portal.reminders.nothing"))
    + (held ? ` ${t("portal.reminders.heldOut", { n: String(held) })}` : "")
    + (r.skipped - held > 0 ? ` ${t("portal.reminders.skipped", { n: String(r.skipped - held) })}` : "");
}

/* One person's reminder for their page: a glowing button while one is due (previewed, then sent or held). When one
 * went in the last day the button stays, greyed, beside the line saying when, and pressing it sends one more anyway
 * (the owner, 16 October 2026: "if it's a reminder it should be greyed out but still pressable if a reminder was sent
 * less than 24 hours"; domain/reminders.mjs › again). When one is otherwise held back (an automatic one booked, a SPILL
 * just offered), it is a plain button that sends one now. */
const RECENT_MS = 24 * 3600 * 1000;
export const remindedRecently = (rm) => !!rm.lastAt && Date.now() - new Date(rm.lastAt).getTime() < RECENT_MS;

/* The row's line: when one last went (and what comes next), or why one can't go yet. Greyed because one
 * went in the last day: say when, then what comes next. */
const rowLine = (rm) => (remindedRecently(rm) ? [t("portal.reminders.last", { when: whenShort(rm.lastAt) }), holdText(rm)].filter(Boolean).join(" · ") : reminderLine(rm));

export function reminderRow(opts) {
  return h("div", { class: "reminder-row" }, reminderButton(opts), h("span", { class: "small muted" }, rowLine(opts.reminder)));
}

/* The same line as its own element, for the journey's Next box (ui.js › journey): there the line stands
 * on its own line, and the button (reminderButton, same opts) joins the step's own button row. */
export function reminderLineEl(opts) {
  return h("p", { class: "small muted journey-reminder-line" }, rowLine(opts.reminder));
}

/* `small`: a row of a list (Membership › Onboarding), where it is one button among many, so it doesn't glow and says the
 * reminder's kind and who it is for to a screen reader alone. */
export function reminderButton({ who, id, name, reminder, where, done, small = false }) {
  const recent = remindedRecently(reminder);
  const held = !recent && !!reminder.hold;
  const label = t(recent ? "portal.reminders.buttonAgain" : "portal.reminders.button", { type: typeLabel(reminder.type) });
  const b = h("button", { type: "button", class: small ? `btn ${recent || held ? "btn-quiet" : "btn-secondary"} btn-small reminder-btn${recent ? " is-recent" : ""}`
    : recent ? "btn btn-secondary reminder-btn is-recent" : held ? "btn btn-secondary reminder-btn" : "btn btn-primary btn-glow reminder-btn" },
    h("span", { class: "i", "aria-hidden": "true", html: iconSvg("mail", { size: 18, strokeWidth: 2 }) }),
    small ? [h("span", {}, t("member.next.remind")), h("span", { class: "visually-hidden" }, `: ${label}, ${name}`)] : h("span", {}, label));
  if (small) b.title = label;
  // Away: no reminder goes until they are back, whoever presses (domain/reminders.mjs › withHolds).
  if (reminder.hold === "away") { b.disabled = true; return b; }
  b.addEventListener("click", async () => {
    const payload = { targets: [{ who, id }], ...(recent || held ? { again: true } : {}) };
    const intro = () => (recent ? t("portal.reminders.previewAgain", { name, type: typeLabel(reminder.type), when: whenShort(reminder.lastAt) })
      : t("portal.reminders.previewOne", { name, type: typeLabel(reminder.type) }));
    let go;
    try { go = await previewSend("reminders.send", payload, { btn: b, hold: true, title: () => t("portal.reminders.previewTitle"), intro }); }
    catch (e) { showError(e, where); return; }
    if (!go) return;
    const old = [...b.childNodes];
    b.disabled = true;
    b.replaceChildren(t("portal.sending"));
    try {
      const r = await callBulkSend("reminders.send", withHold(go, payload));
      b.classList.remove("btn-glow");
      b.replaceChildren(...old);
      where.replaceChildren(notice(sentOrHeld(go, r.queued ? t("portal.reminders.sentOne") : t("portal.reminders.nothing"))));
      if (done) done(r);
    } catch (e) { b.replaceChildren(...old); b.disabled = false; showError(e, where); }
  });
  return b;
}

/* "Last reminded …", "Not reminded yet", or why one can't go yet: the line beside a person's reminder button. */
export function reminderLine(rm) {
  if (rm.hold) return holdText(rm);
  return rm.lastAt ? t("portal.reminders.last", { when: whenShort(rm.lastAt) }) : t("portal.reminders.never");
}

/* The process's own Send Reminders button, for Applicants and People: everyone in those processes who needs a
 * reminder now. Hidden from anyone who can't send them, and while nobody needs one. Just the button (the owner, 16
 * October 2026: "The send reminders button should be better anchored on the right, the helper text seems unnecessary,
 * when you click send reminders it should then show you who you are senidng it to and then why, have you select or
 * delselct people and then you can send"): pressing it lists who would get one, under the reason, every one ticked;
 * untick anyone, then the emails are previewed and sent or held. `lead`: false when the screen already has its main
 * button (a task of yours), so this one is plain. */
export function reminderBulk(ctx, processes, { where, onSent, lead = true } = {}) {
  const wrap = h("div", { class: "reminder-bulk", hidden: true });
  if (!REMIND_CAPS.some((c) => ctx.can(c))) return wrap;
  const btn = h("button", { type: "button", class: `btn ${lead ? "btn-primary" : "btn-secondary"} reminder-bulk-btn`, "aria-haspopup": "dialog" });
  wrap.append(btn);
  const out = where || h("div", { "aria-live": "polite" });
  if (!where) wrap.append(out);
  const draw = async () => {
    let s;
    try { s = await call("reminders.summary"); } catch { return; }
    const mine = processes.filter((p) => s.processes[p]);
    const ready = mine.reduce((n, p) => n + s.processes[p].ready, 0);
    btn.replaceChildren(h("span", { class: "i", "aria-hidden": "true", html: iconSvg("mail", { size: 18, strokeWidth: 2 }) }),
      h("span", {}, t("portal.reminders.bulk.send", { n: String(ready) })));
    btn.disabled = !ready;
    if (lead) btn.classList.add("btn-glow");
    wrap.hidden = !ready;
  };
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    let targets;
    try { targets = await pickReminders(processes, btn); }
    catch (e) { showError(e, out); return; }
    finally { btn.disabled = false; }
    if (!targets || !targets.length) return;
    const payload = { targets };
    let go;
    try { go = await previewSend("reminders.send", payload, { btn, hold: true, skipIfNone: false, title: () => t("portal.reminders.previewTitle"),
      intro: () => t("portal.reminders.previewMany", { n: String(targets.length) }) }); }
    catch (e) { showError(e, out); return; }
    if (!go) return;
    const oldBulk = [...btn.childNodes];
    btn.disabled = true;
    btn.replaceChildren(t("portal.sending"));
    try {
      const r = await callBulkSend("reminders.send", withHold(go, payload));
      const said = sentLine(go, r);
      out.replaceChildren(notice(said));
      announce(said);
      await draw();
      if (onSent) onSent(r);
    } catch (e) { btn.replaceChildren(...oldBulk); btn.disabled = false; showError(e, out); }
  });
  draw();
  return wrap;
}

/* The Case Queue's nudge (the reminders combine, 3 December 2026): the process's own count, as a link.
 * The queue sends nothing itself any more; the link lands here at the process's section, where everyone
 * who can be reminded is already ticked and everyone who cannot is shown with the reason, so this page's
 * one set of hold rules decides the send. Hidden while nobody needs one, like the button it replaces.
 * Callers pass a single process: the link lands on that process's section, and the count is that
 * process's ready count. */
export function reminderLink(ctx, processes) {
  const wrap = h("div", { class: "reminder-bulk", hidden: true });
  if (!REMIND_CAPS.some((c) => ctx.can(c))) return wrap;
  const link = h("a", { class: "btn btn-primary reminder-bulk-btn", href: `#/reminders?process=${processes[0]}` });
  wrap.append(link);
  const draw = async () => {
    let s;
    try { s = await call("reminders.summary"); } catch { return; }
    const mine = processes.filter((p) => s.processes[p]);
    const ready = mine.reduce((n, p) => n + s.processes[p].ready, 0);
    link.replaceChildren(h("span", { class: "i", "aria-hidden": "true", html: iconSvg("mail", { size: 18, strokeWidth: 2 }) }),
      h("span", {}, t("portal.reminders.bulk.send", { n: String(ready) })));
    link.classList.add("btn-glow");
    wrap.hidden = !ready;
  };
  draw();
  return wrap;
}

/* Who would get a reminder, by the reason, each ticked: resolves to the ticked [{ who, id }], or null if cancelled. */
async function pickReminders(processes, opener) {
  const r = await call("reminders.list");
  const groups = r.processes.filter((p) => processes.includes(p.process)).flatMap((p) => p.types)
    .map((g) => ({ type: g.type, people: g.people.filter((x) => !x.hold) })).filter((g) => g.people.length);
  const later = r.processes.filter((p) => processes.includes(p.process)).flatMap((p) => p.types).flatMap((g) => g.people).filter((x) => x.hold).length;
  return new Promise((resolve) => {
    const boxes = [];
    const go = h("button", { type: "button", class: "btn btn-primary" });
    const cancel = h("button", { type: "button", class: "btn btn-secondary" }, t("portal.cancel"));
    const close = h("button", { type: "button", class: "icon-btn", "aria-label": t("portal.close"), html: iconSvg("close", { size: 22 }) });
    const recount = () => {
      const n = boxes.filter((b) => b.el.checked).length;
      go.textContent = t("portal.reminders.pick.next", { n: String(n) });
      go.disabled = !n;
    };
    const lists = groups.map((g, gi) => {
      const all = h("input", { type: "checkbox", id: `pick-all-${gi}`, checked: true });
      const mine = g.people.map((x) => {
        const el = h("input", { type: "checkbox", id: `pick-${gi}-${x.id}`, checked: true });
        const box = { el, who: x.who, id: x.id };
        boxes.push(box);
        el.addEventListener("change", () => { all.checked = mine.every((b) => b.el.checked); all.indeterminate = !all.checked && mine.some((b) => b.el.checked); recount(); });
        return { box, x };
      }).map(({ box, x }) => { box.row = h("li", { class: "pick-row" },
        h("label", { class: "check", for: box.el.id }, box.el,
          h("span", { class: "pick-who" }, h("strong", { "data-data": "" }, x.name), x.isTest ? h("span", { class: "badge badge-warn" }, t("applicants.test")) : null,
            h("span", { class: "small muted" }, detail(x), " · ", x.lastAt ? t("portal.reminders.last", { when: whenShort(x.lastAt) }) : t("portal.reminders.never"))))); return box; });
      all.addEventListener("change", () => { for (const b of mine) b.el.checked = all.checked; all.indeterminate = false; recount(); });
      return h("fieldset", { class: "pick-group" },
        h("legend", {}, h("label", { class: "check", for: all.id }, all, h("span", {}, t("portal.reminders.groupHeading", { type: typeLabel(g.type), n: String(g.people.length) })))),
        h("ul", { class: "pick-list" }, mine.map((b) => b.row)));
    });
    const d = h("dialog", { class: "pick-dialog", "aria-labelledby": "pick-title" },
      h("div", { class: "dialog-head" }, h("h2", { id: "pick-title" }, t("portal.reminders.pick.heading")), close),
      h("div", { class: "dialog-body stack" },
        groups.length ? lists : h("p", {}, t("portal.reminders.none")),
        later ? h("p", { class: "small muted" }, t("portal.reminders.pick.later", { n: String(later) })) : null,
        h("div", { class: "btn-row btn-row-end" }, cancel, go)));
    let result = null;
    go.addEventListener("click", () => { result = boxes.filter((b) => b.el.checked).map((b) => ({ who: b.who, id: b.id })); closeDialog(d); });
    // The discard guard: ticks changed since the picker opened are asked about before it closes.
    const openedWith = snapshotControls(d);
    for (const b of [cancel, close]) b.addEventListener("click", async () => {
      if (controlsDirty(openedWith) && !(await askDiscard())) return;
      closeDialog(d);
    });
    d.addEventListener("cancel", async (e) => {
      if (controlsDirty(openedWith)) { e.preventDefault(); if (await askDiscard()) closeDialog(d); }
    });
    d.addEventListener("close", () => { d.remove(); resolve(result); });
    recount();
    document.body.appendChild(d);
    openDialog(d, opener);
  });
}

/* What the person still has to do, in a few words. */
function detail(x) {
  if (x.session) return h("span", { "data-data": "" }, `${x.session.name} · ${sessionWhen(x.session)}`);
  if (x.formsNeeded && x.formsDone < x.formsNeeded) return t("applicants.forms.count", { done: String(x.formsDone), total: String(x.formsNeeded) });
  if (x.missing) return x.missing.map((m) => t(`portal.home.readiness.${m}`)).join(", ");
  if (x.due) return t("portal.reminders.dueBy", { what: x.spillId || x.ref, when: whenShort(x.due) });
  return "—";
}

async function renderReminders(ctx, _g, params, flash = null) {
  const r = await call("reminders.list");
  /* A nudge can name who it means - ?tick=assignment:<id> from a case's Remind - and then only they
   * start ticked, so the send that follows is the one the nudge pointed at. With no names, everyone
   * who can be reminded starts ticked, as before. Held rows start unticked and disabled either way. */
  const only = new Set(String((params && params.get("tick")) || "").split(",").map((s) => s.trim()).filter(Boolean));
  const out = h("div", { "aria-live": "polite" });
  const boxes = [];
  let preserved = new Map();
  const count = h("span", { class: "muted", "aria-live": "polite" });
  const send = h("button", { type: "button", class: "btn btn-primary btn-push" }, t("portal.reminders.sendTicked"));
  const ticked = () => boxes.filter((b) => b.el.checked);
  const recount = () => {
    const n = ticked().length;
    count.textContent = t("portal.reminders.ticked", { n: String(n) });
    send.disabled = !n;
  };

  const groupSection = (g) => {
    const all = h("input", { type: "checkbox", id: `rem-all-${g.type}`, "aria-label": t("portal.reminders.tickGroup", { type: typeLabel(g.type) }) });
    const mine = [];
    const rows = g.people.map((x) => {
      const was = preserved.get(`${x.who}:${x.id}`);
      const el = h("input", { type: "checkbox", id: `rem-${g.type}-${x.id}`, checked: !x.hold && (was === undefined ? (only.size ? only.has(`${x.who}:${x.id}`) : true) : was), disabled: !!x.hold, "aria-label": t("portal.reminders.tickOne", { name: x.name }) });
      const box = { el, who: x.who, id: x.id };
      boxes.push(box);
      if (!x.hold) mine.push(box);
      el.addEventListener("change", () => { all.checked = mine.length && mine.every((b) => b.el.checked); recount(); });
      // The tick stands in a padded label (.reminder-tick in portal.css): the label is the hit area, at least
      // 24px across (WCAG 2.5.8), so a press beside the box itself still ticks the row.
      return { ...x, tick: h("label", { class: "reminder-tick", for: el.id }, el) };
    });
    all.checked = mine.length > 0 && mine.every((b) => b.el.checked);
    all.disabled = !mine.length;
    all.addEventListener("change", () => { for (const b of mine) b.el.checked = all.checked; recount(); });
    return h("div", { class: "reminder-group" },
      h("h3", {}, t("portal.reminders.groupHeading", { type: typeLabel(g.type), n: String(g.people.length) })),
      table([
        { label: h("label", { class: "reminder-tick", for: all.id }, all), cell: (x) => x.tick },
        { label: t("portal.reminders.col.name"), sort: (x) => x.name, cell: (x) => h("span", { class: "cluster" }, h("a", { href: linkFor(x), "data-data": "" }, x.name), " ",
          x.isTest ? h("span", { class: "badge badge-warn" }, t("applicants.test")) : null) },
        { label: t("portal.reminders.col.what"), cell: detail },
        { label: t("portal.reminders.col.last"), sort: (x) => x.lastAt || "", cell: (x) => h("span", { class: "stack-tight" },
          x.lastAt ? h("span", { class: x.today ? "badge" : "" }, x.today ? t("portal.reminders.today") : whenBrief(x.lastAt)) : h("span", {}, t("portal.reminders.never")),
          x.hold ? h("span", { class: "small muted reminder-hold" }, holdText(x)) : null) },
      ], rows, { caption: typeLabel(g.type) }));
  };

  // "Send to Ticked" acts on the ticks in the tables above it: the row stands inside the last process
  // section that carries tick tables, directly under its last table — not as a page-level row trailing
  // every section, where a trailing section with no tick table of its own (or the section as a whole)
  // stood between the button and the ticks it acts on.
  const tickedRow = h("div", { class: "btn-row reminder-ticked" }, count, send);

  /* The process sections, built from one reminders.list answer. A send rebuilds them from a
   * fresh answer, in place (the workflow review, 3 December 2026): who was just reminded, and
   * who is now held back, changes down the whole list — but the page around the sections (the
   * tabs, the intro, the reader's place) is not drawn again. The ticks start over, as a send
   * leaves everyone it reached held back for now. */
  const buildSections = (data) => {
    boxes.length = 0;
    let lastTickSection = -1;
    data.processes.forEach((p, i) => { if (p.types.some((g) => g.people.length)) lastTickSection = i; });
    // One section per process, each with its own big button for everyone in it who needs a reminder now.
    const nodes = data.processes.map((p, pi) => {
      const people = p.types.flatMap((g) => g.people);
      const ready = people.filter((x) => !x.hold).length;
      const held = people.length - ready;
      const go = h("button", { type: "button", class: "btn btn-primary btn-glow reminder-bulk-btn" },
        h("span", { class: "i", "aria-hidden": "true", html: iconSvg("mail", { size: 18, strokeWidth: 2 }) }),
        h("span", {}, t("portal.reminders.process.send", { n: String(ready), process: processLabel(p.process) })));
      go.addEventListener("click", async () => {
        const payload = { processes: [p.process] };
        let ok;
        try { ok = await previewSend("reminders.send", payload, { btn: go, hold: true, title: () => t("portal.reminders.previewTitle"),
          intro: () => t("portal.reminders.previewProcess", { n: String(ready), process: processLabel(p.process) }) }); }
        catch (e) { showError(e, out); return; }
        if (!ok) return;
        const oldGo = [...go.childNodes];
        go.disabled = true;
        go.replaceChildren(t("portal.sending"));
        try { const res = await callBulkSend("reminders.send", withHold(ok, payload)); const said = sentLine(ok, res); await refresh(said); announce(said); }
        catch (e) { go.replaceChildren(...oldGo); go.disabled = false; showError(e, out); }
      });
      const groups = p.types.filter((g) => g.people.length);
      return h("section", { class: "card reminder-process", id: `process-${p.process}`, tabindex: "-1" },
        h("div", { class: "reminder-process-head" },
          h("h2", {}, processLabel(p.process)),
          h("div", { class: "cluster" }, ready ? go : null, " ", held ? h("span", { class: "small muted" }, t("portal.reminders.bulk.held", { n: String(held) })) : null, " ",
            groups.length ? null : h("span", { class: "muted" }, t("portal.reminders.processNone")))),
        groups.map(groupSection),
        pi === lastTickSection ? tickedRow : null);
    });
    if (lastTickSection < 0 && data.processes.some((p) => p.types.some((g) => g.people.length))) nodes.push(tickedRow);
    recount();
    return nodes;
  };
  const holder = h("div", {});
  const refresh = async (said) => {
    // The ticks made by hand are kept across the rebuild, the way Matching's Refresh keeps
    // its ticks: who was unticked stays unticked, unless the send itself put them on hold.
    preserved = new Map(boxes.map((b) => [`${b.who}:${b.id}`, b.el.checked]));
    let fresh;
    try { fresh = await call("reminders.list"); } catch (e) { showError(e, out); return; }
    holder.replaceChildren(...buildSections(fresh));
    out.replaceChildren(notice(said));
  };

  send.addEventListener("click", async () => {
    const targets = ticked().map((b) => ({ who: b.who, id: b.id }));
    if (!targets.length) return;
    let go;
    try { go = await previewSend("reminders.send", { targets }, { btn: send, hold: true, skipIfNone: false, title: () => t("portal.reminders.previewTitle"), intro: () => t("portal.reminders.previewMany", { n: String(targets.length) }) }); }
    catch (e) { showError(e, out); return; }
    if (!go) return;
    send.disabled = true;
    send.textContent = t("portal.sending");
    try {
      const res = await callBulkSend("reminders.send", withHold(go, { targets }));
      const said = sentLine(go, res);
      await refresh(said);
      announce(said);
    } catch (e) { send.disabled = false; send.textContent = t("portal.reminders.sendTicked"); showError(e, out); }
  });
  recount();

  const anyone = r.processes.some((p) => p.types.some((g) => g.people.length));
  if (anyone) holder.append(...buildSections(r));
  page(t("portal.mail.heading"), mailTabs(ctx, "reminders"), flash ? notice(flash) : null, h("div", { html: md("portal.reminders.intro", { h: String(r.gapHours) }) }),
    out,
    anyone ? holder : h("p", { class: "muted" }, t("portal.reminders.none")));
  const focus = params && params.get("process");
  if (focus) { const el = document.getElementById(`process-${focus}`); if (el) { el.scrollIntoView({ block: "start" }); el.focus({ preventScroll: true }); } }
}

/* ---------------- held mail ---------------- */

/* #/held: the door to the Held view (held-view.js). Whoever may open the Mail Queue lands on its
 * Held fold; everyone else gets the same view drawn here, under the Mail tabs the way it stood
 * when it was a tab of its own (the whole mail queue is the first Mail tab, for whoever may open
 * it — the owner, 11 October 2026: "an option to access the mail queue in held mail"). */
async function renderHeld(ctx, _g, params, flash = null) {
  if (ctx.can("ops.queue")) { ctx.show("#/mail?view=held"); return; }
  const held = await heldView(ctx);
  page(t("portal.mail.heading"), mailTabs(ctx, "held"), flash ? notice(flash) : null,
    ...held.nodes);
}
