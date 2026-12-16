/* ============================================================================
   projects.js — Badger Supports Connect · the Engagement Project Dashboard.

   Built 12 November 2026 (PROJECT-DASHBOARD) from the reviewed plan and preview
   (Codex review copy, commit e109b46). One renderer draws the board, the
   first-use setup copy and every deep link, so what a member configures in
   setup is what the board shows. All state comes from the proj* actions —
   server and Mock halves share shapes, tiers and sentences — and every write
   ends in a reload, so the screen shows what was actually stored.

   The dashboard has a master switch (Admin › Project Dashboard, super admins).
   Off means off: this page says so, deep links land here and are refused by
   the server, and the Engagement page keeps its Communications Dashboard lead.
   ============================================================================ */
/* global window, document */
(function (root) {
"use strict";

var BSI = (root.BSI = root.BSI || {});
function D() { return BSI.dom; }
function C() { return BSI.components; }
function H() { return BSI.host || {}; }

function edt(key, text) {
  var t = H().text;
  return typeof t === "function" ? asText(t(key, text)) : text;
}
var ENT_BOX = null;
function asText(s) {
  s = String(s == null ? "" : s);
  if (s.indexOf("&") < 0) return s;
  ENT_BOX = ENT_BOX || document.createElement("textarea");
  ENT_BOX.innerHTML = s;
  return ENT_BOX.value;
}
function fmt(key, tpl, vars) {
  return String(tpl).replace(/\{(\w+)\}/g, function (m, k) {
    return (vars && vars[k] != null) ? String(vars[k]) : m;
  });
}
function newKey() {
  var f = H().requestKey;
  return typeof f === "function" ? f() : "";
}
function api(action, payload) {
  var f = H().api;
  return typeof f === "function" ? f(action, payload || {}) : Promise.resolve({ ok: false, error: "Unavailable." });
}
function me() { return (H().user && H().user()) || null; }
function myPrefs() { var u = me(); return (u && u.prefs) || {}; }

/* ------------------------------------------------ registries (twins of projcore) */
var PD_STATUSES = [
  { id: "draft", label: "Draft", tone: "grey" }, { id: "waiting", label: "Unassigned", tone: "gold" },
  { id: "in-progress", label: "In Progress", tone: "blue" }, { id: "wait", label: "Wait", tone: "purple" },
  { id: "review", label: "Review", tone: "orange" }, { id: "approved", label: "Approved", tone: "teal" },
  { id: "posted", label: "Posted", tone: "green" }, { id: "cancelled", label: "Cancelled", tone: "red" }
];
/* Agenda export (owner, 12 Nov 2026): the fields an export line may carry, in
   line order, and the separators Board Settings may save. Twins of projcore's
   PROJ_EXPORT_FIELDS / PROJ_EXPORT_SEPARATORS. Name is always carried. */
var PD_EXPORT_FIELDS = [
  { id: "name", label: "Name" }, { id: "postDate", label: "Post Date" },
  { id: "assignees", label: "Assigned To" }, { id: "status", label: "Status" },
  { id: "format", label: "Format" }, { id: "category", label: "Category" },
  { id: "period", label: "Period" }
];
var PD_EXPORT_SEPARATORS = [" - ", " · ", " | ", ": "];
var PD_REQ_STATUSES = { draft: "Draft", pending: "Waiting for review", returned: "Returned", created: "Work created" };
function pdRequestStatusLabel(id) { return PD_REQ_STATUSES[id] || String(id || ""); }
function pdStatusLabel(id) {
  var labels = (settings() && settings().statusLabels) || {};
  if (labels[id]) return labels[id];
  var hit = PD_STATUSES.filter(function (x) { return x.id === id; })[0];
  return hit ? hit.label : String(id || "");
}
function pdStatusTone(id) {
  var tones = (settings() && settings().statusTones) || {};
  if (tones[id]) return tones[id];
  var hit = PD_STATUSES.filter(function (x) { return x.id === id; })[0];
  return hit ? hit.tone : "grey";
}
var PD_COLUMNS = [
  { id: "period", label: "Period", w: 92 }, { id: "name", label: "Name", w: 234 },
  { id: "next", label: "Next Action", w: 176 }, { id: "postDate", label: "Post Date", w: 132 },
  { id: "status", label: "Status", w: 190 }, { id: "assignees", label: "Assigned to", w: 172 },
  { id: "file", label: "File", w: 196 }, { id: "comments", label: "Comments", w: 196 },
  { id: "format", label: "Format", w: 130 }, { id: "category", label: "Category", w: 142 },
  { id: "description", label: "Description", w: 224 }, { id: "example", label: "Example", w: 172 },
  { id: "updated", label: "Last updated", w: 150 }
];
var PD_PRESERVE = ["period", "name", "next", "postDate", "status", "assignees", "file", "comments", "format", "category", "description", "example", "updated"];
var PD_PALETTES = ["pastel-yellow", "pastel-blue", "pastel-green", "pastel-pink", "pastel-purple", "bright-red", "bright-blue", "bright-green", "bright-gold", "bright-purple"];
/* Responsive drop order, first dropped first — twin of PROJ_DROP_ORDER in projcore (fixes2).
   Assigned to is dropped LAST, so assignments stay visible at desktop and shell widths. */
var PD_DROP_ORDER = ["example", "description", "category", "comments", "file", "format", "updated", "period", "postDate", "status", "assignees"];
/* Roles a manager may highlight, twin of PROJ_ROLE_HIGHLIGHTS in projcore (fixes2). */
var PD_ROLES = [
  { id: "exec", label: "Executive Director" }, { id: "director", label: "Director" },
  { id: "ad", label: "Associate Director" }, { id: "coordinator", label: "Coordinator" },
  { id: "lpf", label: "Lead Peer Facilitator" }, { id: "lead", label: "Lead contact on the item" }
];
function pdRolePalette(person, sg) {
  var styles = (sg && sg.roleStyles) || {};
  if (!Object.keys(styles).length) return "";
  if (person.lead && styles.lead) return styles.lead;
  var kinds = person.kinds || [];
  for (var i = 0; i < kinds.length; i++) if (styles[kinds[i]]) return styles[kinds[i]];
  return "";
}
function pdCol(id) { return PD_COLUMNS.filter(function (c) { return c.id === id; })[0]; }
/* twin of projFriendlyLabel: known services by exact host, never a lookalike */
function pdFriendly(url) {
  var x; try { x = new URL(String(url || "")); } catch (e) { return ""; }
  var host = x.hostname.toLowerCase();
  if (host === "www.canva.com" || host === "canva.com") return "Canva";
  if (host === "docs.google.com") {
    if (x.pathname.indexOf("/spreadsheets/") !== -1) return "Sheets";
    if (x.pathname.indexOf("/document/") !== -1) return "Docs";
    if (x.pathname.indexOf("/presentation/") !== -1) return "Slides";
    return "Docs";
  }
  if (host === "drive.google.com") return "Drive";
  if (host === "forms.gle") return "Forms";
  var first = host.replace(/^www\./, "").split(".")[0];
  return first ? first.charAt(0).toUpperCase() + first.slice(1) : host;
}
function pdValidUrl(v) {
  if (typeof v !== "string") return false;
  var t = v.trim();
  if (!t || t.length > 2000) return false;
  try { var x = new URL(t); return x.protocol === "http:" || x.protocol === "https:"; } catch (e) { return false; }
}

/* ---------------------------------------------------------------- state */
var S = {
  tab: "board", boot: null, board: null, error: "", openInspect: false,
  colFilters: {}, selected: {}, width: 1280, metricsFrom: "", metricsTo: "",
  setupCols: null, setupSkipped: false, hoverTimer: 0, doneOpen: false
};
var ROOT = null;
function settings() { return (S.board && S.board.settings) || {}; }
function toast(msg) { if (C() && C().toast) C().toast(msg); }
/* WF265-14 - A "Missing:" REFUSAL NAMES THE FORM'S LABELS, NOT ITS KEYS. The server
   answers with machine field keys ("directorate, formats, eventName"); PD_REQ_FIELDS
   already holds the key-to-label map for the request form, so the keys in that list are
   translated here, the one place every refusal is shown. Keys this page does not know
   (the board settings' own field names) pass through as they are. */
function pdMissingWords(msg) {
  if (!msg || String(msg).indexOf("Missing:") === -1) return msg;
  return String(msg).replace(/Missing: ([^.;]+)/, function (_, list) {
    var labels = list.split(",").map(function (k) {
      k = k.trim();
      var f = (typeof PD_REQ_FIELDS !== "undefined" ? PD_REQ_FIELDS : []).filter(function (x) { return x[0] === k; })[0];
      return f ? f[2] : k;
    });
    return "Missing: " + labels.join(", ");
  });
}
function fail(r, fallback) { toast(pdMissingWords((r && r.error) || fallback || edt("pd:err:generic", "Unable to Save. Try again."))); }
function staleSettings(r) {
  return !!(r && r.error && r.error === edt("srv:proj:stale", "Unable to Save. The board settings changed since you opened them. Reload and make your change again."));
}
/* A stale settings save reloads the page, so every Settings section recovers
   the same way (workflow review 200, item 200); other refusals keep the
   plain error the fail() helper shows. */
function settingsFail(r) { if (staleSettings(r)) { toast(r.error); reload(); } else fail(r); }
function canManage() { return !!(S.board && S.board.manager) || !!(S.boot && S.boot.admin); }
function formatLabel(id) {
  var f = (settings().formats || []).filter(function (x) { return x.id === id; })[0];
  return f ? f.label : (id || "");
}
function categoryLabel(id) {
  var f = (settings().categories || []).filter(function (x) { return x.id === id; })[0];
  return f ? f.label : (id || "");
}
function isMine(item) {
  var u = me();
  return !!u && (item.assignees || []).some(function (a) { return a.username === u.username; });
}
function canAct(item) { return canManage() || isMine(item); }
/* twin of projNextAction in projcore: derived from the record and who is looking */
function pdNext(item) {
  var u = me();
  var viewer = { manager: canManage(), assignee: isMine(item),
    requester: !!(item.requester && u && item.requester.username === u.username),
    requesterPending: !!(item.requesterReview && item.requesterReview.pending) };
  var st = item.status;
  if (st === "posted") return { kind: "text", label: "Posted", icon: "check" };
  if (st === "cancelled") return { kind: "text", label: "Cancelled", icon: "close" };
  var hasLink = pdValidUrl(item.outputUrl);
  if (st === "review") {
    if (viewer.manager) return { kind: "action", action: "review", label: "Review", icon: "eye" };
    return { kind: "text", label: "With manager", icon: "clock" };
  }
  if (st === "approved") {
    if (viewer.requesterPending) {
      if (viewer.requester) return { kind: "action", action: "requester-review", label: "Review", icon: "eye" };
      if (viewer.manager) return { kind: "text", label: "Waiting for requester", icon: "clock" };
      return { kind: "text", label: "With manager", icon: "clock" };
    }
    if (viewer.manager) return { kind: "action", action: "post", label: "Mark Posted", icon: "check" };
    return { kind: "text", label: "With manager", icon: "clock" };
  }
  if (!(item.assignees || []).length) {
    if (viewer.manager) return { kind: "action", action: "assign", label: "Assign people", icon: "users" };
    return { kind: "text", label: "Unassigned", icon: "users" };
  }
  if (!hasLink) {
    if (viewer.manager || viewer.assignee) return { kind: "action", action: "add-link", label: "Add link", icon: "link" };
    return { kind: "text", label: "No link yet", icon: "link" };
  }
  if (viewer.manager || viewer.assignee) return { kind: "action", action: "submit", label: "Submit for review", icon: "upload" };
  return { kind: "text", label: "In progress", icon: "clock" };
}

/* ---------------------------------------------------------- data loading */
function loadBoard(then) {
  return api("projectsBoot", {}).then(function (boot) {
    S.boot = boot && boot.ok ? boot : { ok: false, error: (boot && boot.error) || "" };
    if (!S.boot.ok || !S.boot.on) { S.board = null; if (then) then(); return; }
    return api("projBoard", S.openInspect ? { inspect: true } : {}).then(function (b) {
      if (b && b.ok && !b.off) {
        if (!b.settings && b.board) b.settings = b.board;   /* assignee read carries the public board slice */
        S.board = b;
      } else { S.board = null; }
      S.error = b && !b.ok ? (b.error || "") : "";
      if (then) then();
    });
  });
}
function reload(then) { return loadBoard(function () { draw(); if (then) then(); }); }

/* ------------------------------------------- which columns fit, in order */
/* Personal choice first, responsive hiding second: chosen columns are dropped
   from the END of the preservation order until the row fits, and Name and Next
   Action are never dropped, so the row never needs sideways scrolling. */
function chosenColumns() {
  var pref = (myPrefs().projectView) || {};
  var sg = settings();
  var mine = !canManage();
  var cols = null;
  if (Array.isArray(pref.cols) && pref.cols.length) cols = pref.cols.slice();
  else if (mine && Array.isArray(sg.assigneeDefaultCols)) cols = sg.assigneeDefaultCols.slice();
  else if (!mine && Array.isArray(sg.managerDefaultCols)) cols = sg.managerDefaultCols.slice();
  else cols = ["period", "name", "next", "postDate", "status", "assignees", "file", "format"];
  if (mine) cols = cols.filter(function (id) { return id !== "assignees"; });
  else if (cols.indexOf("assignees") === -1) cols.push("assignees");   /* a manager's board always carries Assigned to; it is never a stored personal choice (savePrefObject refuses it, for everyone) */
  if (cols.indexOf("name") === -1) cols.unshift("name");
  if (cols.indexOf("next") === -1) cols.splice(cols.indexOf("name") + 1, 0, "next");
  return PD_PRESERVE.filter(function (id) { return cols.indexOf(id) !== -1; });
}
function visibleColumns(width, chosen, withSelect) {
  var cols = chosen.slice();
  var total = function (list) {
    /* +58: the row's leading tile track (3rem) and its gap are structural,
       so the fit test budgets for them like any chosen column. +44 more when
       the manager's Select column rides at the far left (fixes2). */
    return list.reduce(function (a, id) { return a + (pdCol(id) ? pdCol(id).w : 120); }, 0) + list.length * 10 + 58 + (withSelect ? 44 : 0);
  };
  while (cols.length > 2 && total(cols) > width) {
    var drop = null;
    for (var i = 0; i < PD_DROP_ORDER.length; i++) {
      if (cols.indexOf(PD_DROP_ORDER[i]) !== -1) { drop = PD_DROP_ORDER[i]; break; }
    }
    if (!drop) break;
    cols = cols.filter(function (x) { return x !== drop; });
  }
  return cols;
}

/* ------------------------------------------------------------- the board */
function initials(name) {
  return String(name || "?").split(/\s+/).map(function (w) { return w.charAt(0); }).slice(0, 2).join("").toUpperCase();
}
function avatarStack(item) {
  var d = D();
  var wrap = d.h("span", { class: "pd-people-cell" });
  (item.assignees || []).forEach(function (p) {
    var line = d.h("span", { class: "pd-person2" });
    var rp = pdRolePalette(p, settings());
    if (rp) { line.classList.add("pd-role-hl", "pd-hl-" + rp); line.title = edt("pd:board:role-highlighted", "Highlighted role"); }
    if (p.photo) {
      line.appendChild(d.h("img", { class: "pd-avatar-img", src: p.photo, alt: "" }));
    } else {
      line.appendChild(d.h("span", { class: "pd-avatar", text: initials(p.name) }));
    }
    var nm = d.h("span", { class: "pd-pname" + (p.lead ? " pd-pname-lead" : ""), text: p.name });
    if (p.lead) nm.title = edt("pd:board:lead", "Lead contact");
    line.appendChild(nm);
    wrap.appendChild(line);
  });
  if (item.othersCount) wrap.appendChild(d.h("span", { class: "pd-others", text: "+" + item.othersCount, title: edt("pd:board:others", "and others") }));
  if (!(item.assignees || []).length && !item.othersCount) wrap.appendChild(d.h("span", { class: "pd-unassigned", text: edt("pd:board:unassigned", "Unassigned") }));
  return wrap;
}
function cellNode(item, colId, opts) {
  var d = D(), sg = (opts && opts.settings) || settings();
  var td = d.h("div", { class: "pd-cell pd-c-" + colId, data: { col: colId } });
  var hl = sg.columnStyles && sg.columnStyles[colId];
  if (hl) td.classList.add("pd-hl-" + hl);
  var setup = !!(opts && opts.setup);
  if (colId === "period") {
    td.title = edt("pd:board:period-title", "Calculated from Post Date. Edit Post Date to change.");
    if (item.period) td.appendChild(d.h("span", { class: "pd-periodtag pd-tone-" + periodTone(item, sg), text: item.period.label }));
    else td.textContent = "—";
  }
  else if (colId === "name") {
    var nameCol = d.h("span", { class: "pd-namecol" });
    var nameRow = d.h("span", { class: "pd-namerow" });
    var fullName = item.name || edt("pd:board:untitled", "Untitled");
    var nm = d.h("span", { class: "pd-name" });
    nm.addEventListener("click", function () { if (!setup) openDetails(item); });
    /* The pencil and details buttons form one atomic inline group after the name
       text (owner, name/avatar fix): because the group participates in the same
       inline flow as the words, it lands after the final letter on the LAST line
       when the name wraps, instead of beside the top of the name's flex box.
       The last word and the group are one no-wrap tail unit: a name that fits on
       one line by itself but not with the group would otherwise leave the group
       orphaned alone on the next line — the tail wraps whole instead, so the
       group always sits beside the final word. A last word longer than 16
       characters keeps the plain flow, so a very long word can still wrap. */
    var nameActions = null;
    if (!setup) {
      nameActions = d.h("span", { class: "pd-name-actions" });
      if (canManage()) nameActions.appendChild(pencilBtn(item, "name"));
      var info = d.h("button", { class: "pd-info", type: "button", "aria-label": fmt("pd:board:details-for", "Details for {name}", { name: item.name || "" }) });
      info.appendChild(d.icon("help"));
      info.addEventListener("click", function (ev) { ev.stopPropagation(); openDetails(item); });
      nameActions.appendChild(info);
    }
    var cut = fullName.lastIndexOf(" ");
    var tailWord = cut > 0 ? fullName.slice(cut + 1) : "";
    if (nameActions && tailWord && tailWord.length <= 16) {
      nm.textContent = fullName.slice(0, cut + 1);
      var tail = d.h("span", { class: "pd-name-tail", text: tailWord });
      tail.addEventListener("click", function () { if (!setup) openDetails(item); });
      nameRow.appendChild(nm);
      nameRow.appendChild(tail);
      tail.appendChild(nameActions);
    } else {
      nm.textContent = fullName;
      nameRow.appendChild(nm);
      if (nameActions) nameRow.appendChild(nameActions);
    }
    nameCol.appendChild(nameRow);
    var flag = draftFlag(item, sg);
    if (flag) nameCol.appendChild(flag);
    td.appendChild(nameCol);
  }
  else if (colId === "next") {
    var nx = pdNext(item);
    /* Next Action is always a button (owner, fixes2). Colour rule: the main forward
       step for the item's status (Submit for review, Review, Mark Posted) is primary;
       neutral supporting steps (Assign people, Add link) are secondary; the terminal
       negative state (Cancelled) is danger/red; other shown states (Posted, With
       manager, Waiting, In progress, Unassigned, No link yet) are quiet buttons that
       still open the item, exactly as the old text-styled control did. */
    var nxKind = nx.kind === "action"
      ? ((nx.action === "submit" || nx.action === "review" || nx.action === "requester-review" || nx.action === "post") ? "primary" : "secondary")
      : (item.status === "cancelled" ? "danger" : "quiet");
    if (!setup) {
      td.appendChild(C().button({ kind: nxKind, label: nx.label, icon: nx.icon, onClick: function () {
        if (nx.kind === "action") nextAction(item, nx.action); else openDetails(item);
      } }));
    } else {
      var off = d.h("span", { class: "pd-next-off" });
      if (nx.icon) off.appendChild(d.icon(nx.icon));
      off.appendChild(d.h("span", { text: nx.label || "" }));
      td.appendChild(off);
    }
  }
  else if (colId === "postDate") {
    var stack = d.h("span", { class: "pd-datestack" });
    stack.appendChild(d.h("span", { class: "pd-date", text: item.postDate ? fmtPostDate(item) : "—" }));
    var urg = pdUrgency(item);
    if (urg) stack.appendChild(d.h("span", { class: "pd-urgency " + urg.cls, text: urg.text }));
    td.appendChild(stack);
    if (!setup && canManage()) td.appendChild(pencilBtn(item, "postDate"));
  }
  else if (colId === "status") {
    if (!setup && canAct(item) && item.status !== "posted") td.appendChild(statusSelect(item));
    else td.appendChild(pdPill(item));
  }
  else if (colId === "assignees") { td.appendChild(avatarStack(item)); if (!setup && canManage()) td.appendChild(pencilBtn(item, "assignees")); }
  else if (colId === "file") {
    if (item.outputUrl) {
      td.appendChild(d.h("a", { class: "pd-file-link", href: item.outputUrl, target: "_blank", rel: "noopener", text: item.outputLabel || pdFriendly(item.outputUrl) || item.outputUrl }));
    } else if (item.outputLabel) {
      td.appendChild(d.h("span", { class: "pd-file-label", text: item.outputLabel, title: edt("pd:board:label-nolink", "A label with no link yet") }));
    } else {
      td.appendChild(d.h("span", { class: "pd-file-none", text: "—" }));
    }
    if (!setup && canAct(item)) td.appendChild(pencilBtn(item, "file"));
  }
  else if (colId === "comments") { td.appendChild(textCell(item, "comments", setup, false)); }
  else if (colId === "format") { td.appendChild(selectCell(item, "formatId", formatLabel(item.formatId), sg.formats || [], setup)); }
  else if (colId === "category") { td.appendChild(selectCell(item, "categoryId", categoryLabel(item.categoryId), sg.categories || [], setup)); }
  else if (colId === "description") { td.appendChild(textCell(item, "description", setup, true)); }
  else if (colId === "example") {
    if (item.exampleUrl) td.appendChild(d.h("a", { class: "pd-file-link", href: item.exampleUrl, target: "_blank", rel: "noopener", text: item.exampleLabel || pdFriendly(item.exampleUrl) || item.exampleUrl }));
    else td.appendChild(d.h("span", { text: item.exampleLabel || "—" }));
    if (!setup && canManage()) td.appendChild(pencilBtn(item, "exampleUrl"));
  }
  else if (colId === "updated") {
    /* Last updated (owner, 16 November 2026): the item's own updatedAt, which the
       server has always sent, in the board's timezone, short enough for a cell. */
    td.appendChild(d.h("span", { class: "pd-updated", text: fmtUpdated(item) || "—" }));
  }
  return td;
}
/* updatedAt is an instant, not a civil date: it is read in the board's timezone. */
function fmtPostDate(item) {
  var v = (item && item.postDate) || "";
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return v;
  return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).toLocaleDateString("en-US",
    { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}
function fmtUpdated(item) {
  if (!item || !item.updatedAt) return "";
  var t = new Date(item.updatedAt);
  if (isNaN(t.getTime())) return "";
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: settings().timezone || "America/Chicago",
      month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(t);
  } catch (e) { return ""; }
}
function textCell(item, field, setup, mgrOnly) {
  var d = D();
  var span = d.h("span", { class: "pd-txt", text: item[field] || "—" });
  if (!setup && (mgrOnly ? canManage() : canAct(item))) {
    return d.h("span", { class: "pd-txtwrap" }, span, pencilBtn(item, field));
  }
  return span;
}
function selectCell(item, field, label, options, setup) {
  var d = D();
  var entry = (options || []).filter(function (o) { return o.id === item[field]; })[0];
  var tone = entry && entry.tone ? entry.tone : "grey";
  if (setup || !canManage()) {
    if (!item[field]) return d.h("span", { class: "pd-txt", text: "—" });
    return d.h("span", { class: "pd-pill pd-tone-" + tone, text: label || "—" });
  }
  var sel = d.h("select", { class: "pd-cell-sel pd-pill pd-tone-" + tone, "aria-label": field === "formatId" ? edt("pd:f:format", "Format") : edt("pd:f:category", "Category") });
  sel.appendChild(d.h("option", { value: "", text: "—" }));
  options.forEach(function (o) {
    var op = d.h("option", { value: o.id, text: o.label });
    if (o.id === item[field]) op.selected = true;
    sel.appendChild(op);
  });
  sel.addEventListener("change", function () {
    /* The status select's rule (recommendation 14), on the same shape: one
       change at a time, so a second cannot send a stale version. */
    sel.disabled = true;
    var patch = {}; patch[field] = sel.value;
    saveUpdate(item, patch, function () { toast(edt("pd:toast:saved", "Saved.")); });
  });
  return sel;
}
function pencilBtn(item, field) {
  var d = D();
  var b = d.h("button", { class: "pd-pencil", type: "button", "aria-label": edt("pd:board:edit-field", "Edit"), text: "✎" });
  b.addEventListener("click", function (ev) {
    ev.stopPropagation();
    if (field === "assignees") openAssign(item);
    else if (field === "file") openLink(item);
    /* The name pencil sits inside the inline action group (and sometimes the
       no-wrap tail), so its inline editor is hosted by the whole name row,
       exactly as when the pencil was a direct child of the row. */
    else startInlineEdit(item, field, field === "name" ? (b.closest(".pd-namerow") || b.parentElement) : b.parentElement);
  });
  return b;
}
function pdPill(item) {
  var d = D();
  return d.h("span", { class: "pd-pill pd-tone-" + pdStatusTone(item.status), text: pdStatusLabel(item.status) });
}

/* ------------------------------------- presentation (redesign, 12 Nov 2026)
   Restored toward the approved mockup and the owner's directions of the same
   day: period tags take colors in turn; Post Date carries its urgency line;
   drafts say what they still need; every row leads with a visual tile; and
   filtering lives in the column headers, Sheets-style, not in a toolbar. */

/* Period colors: the mockup cycles five tones by period order, so neighbouring
   periods never share a color. Yellow and rose land on the board's gold and
   red — the tones this site's palette already names. */
var PD_PERIOD_TONES = ["pink", "blue", "green", "gold", "red"];
function periodToneFor(periodId, sg) {
  sg = sg || settings();
  if (!periodId) return "grey";
  if (sg.periodMode === "week") {
    var m = /(\d+)/.exec(periodId);
    var n = m ? parseInt(m[1], 10) : 1;
    return PD_PERIOD_TONES[(((n - 1) % 5) + 5) % 5];
  }
  var list = sg.periods || [];
  for (var i = 0; i < list.length; i++) if (list[i].id === periodId) return PD_PERIOD_TONES[i % 5];
  return "grey";
}
function periodTone(item, sg) {
  if (!item.period) return "grey";
  return periodToneFor(item.period.id, sg || settings());
}

/* The urgency line under a Post Date: quiet for far-off work, unmistakable
   when a date has passed. Terminal states and drafts carry no line — the
   draft flag under the Name does that work. */
function pdTodayCivil() {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: settings().timezone || "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  } catch (e) {
    var n = new Date();
    function p(x) { return (x < 10 ? "0" : "") + x; }
    return n.getFullYear() + "-" + p(n.getMonth() + 1) + "-" + p(n.getDate());
  }
}
function pdDaysBetween(a, b) {
  function t(s) { var p = String(s || "").split("-"); return Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2])); }
  return Math.round((t(b) - t(a)) / 86400000);
}
function pdUrgency(item) {
  var st = item.status;
  if (st === "draft" || st === "posted" || st === "cancelled") return null;
  if (!item.postDate) return { cls: "pd-urg-overdue", text: edt("pd:board:date-needed", "Date needed") };
  var days = pdDaysBetween(pdTodayCivil(), item.postDate);
  if (days < 0) return { cls: "pd-urg-overdue", text: fmt("pd:board:overdue", "{n}d overdue", { n: -days }) };
  if (days === 0) return { cls: "pd-urg-today", text: edt("pd:board:due-today", "Due today") };
  if (days <= 7) return { cls: "pd-urg-soon", text: days === 1 ? edt("pd:board:in-day", "In 1 day") : fmt("pd:board:in-days", "In {n} days", { n: days }) };
  return null;
}

/* A draft says what it still needs, from the board's own required-fields
   setting (the assignee read does not carry that list, so no flag is shown
   rather than a guessed one). */
function draftFlag(item, sg) {
  if (item.status !== "draft") return null;
  var req = sg && sg.requiredFields;
  if (!Array.isArray(req)) return null;
  var missing = [];
  if (req.indexOf("postDate") !== -1 && !item.postDate) missing.push(edt("pd:f:postdate", "Post Date"));
  if (req.indexOf("assignees") !== -1 && !(item.assignees || []).length) missing.push(edt("pd:f:assigned", "Assigned to"));
  if (req.indexOf("format") !== -1 && !item.formatId) missing.push(edt("pd:f:format", "Format"));
  if (req.indexOf("category") !== -1 && !item.categoryId) missing.push(edt("pd:f:category", "Category"));
  if (req.indexOf("description") !== -1 && !item.description) missing.push(edt("pd:f:description", "Description"));
  if (req.indexOf("example") !== -1 && !item.exampleUrl) missing.push(edt("pd:f:example", "Example"));
  var d = D();
  if (missing.length) return d.h("span", { class: "pd-draftflag", text: fmt("pd:board:needs", "Needs {list}", { list: missing.join(", ") }) });
  return d.h("span", { class: "pd-draftflag pd-draftready", text: edt("pd:board:ready", "Ready to finalize") });
}

/* The tile that leads each row (owner's direction, 12 Nov 2026): the item's
   own image when its Content or Example link points at one — a direct image
   address, or a Drive file, whose thumbnail is the render — and otherwise a
   format icon on the format's tone. Links only, as everywhere on this board:
   a tile renders an existing link or it is an icon; nothing is stored. */
function tileImageUrl(item) {
  var urls = [item.outputUrl, item.exampleUrl];
  for (var i = 0; i < urls.length; i++) {
    var u = urls[i];
    if (!pdValidUrl(u)) continue;
    var x; try { x = new URL(u); } catch (e) { continue; }
    if (/\.(png|jpe?g|gif|webp|avif)$/i.test(x.pathname)) return u;
    if (x.hostname === "drive.google.com") {
      var m = /\/file\/d\/([^/]+)/.exec(x.pathname);
      var id = m ? m[1] : x.searchParams.get("id");
      if (id) return "https://drive.google.com/thumbnail?id=" + encodeURIComponent(id) + "&sz=w160-h160";
    }
  }
  return "";
}
function formatTone(item) {
  var f = (settings().formats || []).filter(function (x) { return x.id === item.formatId; })[0];
  return f && f.tone ? f.tone : "grey";
}
function formatIcon(item) {
  var id = item.formatId || "";
  if (id === "insta-post") return "instagram";
  if (id === "insta-story") return "phone";
  if (id === "tiktok-reel") return "play";
  if (id === "newsletter" || id === "email") return "mail";
  if (id === "flyer") return "image";
  if (id === "blog") return "book";
  var label = formatLabel(id).toLowerCase();
  if (/reel|tiktok|video/.test(label)) return "play";
  if (/stor/.test(label)) return "phone";
  if (/instagram/.test(label)) return "instagram";
  if (/newsletter|mail/.test(label)) return "mail";
  if (/photo|image|post|flyer|graphic/.test(label)) return "image";
  if (/blog|article/.test(label)) return "book";
  return "grid";
}
function formatTile(item) {
  var d = D();
  var t = d.h("span", { class: "pd-tile pd-tone-" + formatTone(item) });
  var lab = formatLabel(item.formatId);
  if (lab) t.title = lab;
  t.appendChild(d.icon(formatIcon(item)));
  return t;
}
function tileNode(item) {
  var url = tileImageUrl(item);
  if (!url) return formatTile(item);
  var d = D();
  var img = d.h("img", { class: "pd-tile-img", src: url, alt: "", loading: "lazy" });
  img.addEventListener("error", function () { img.replaceWith(formatTile(item)); });
  return img;
}

/* Column filters: ticking values in a column's menu hides the rows whose
   value is unticked. State is the set of EXCLUDED keys per column; an absent
   column filters nothing. One Assignee column row survives while any of its
   people survives. */
var PD_FILTERABLE = { status: true, assignees: true, period: true, format: true };
function filterExcluded(colId) { return (S.colFilters && S.colFilters[colId]) || {}; }
function filterActive(colId) { return Object.keys(filterExcluded(colId)).length > 0; }
function anyFilterActive() { return Object.keys(PD_FILTERABLE).some(function (c) { return filterActive(c); }); }
function itemFilterKeys(item, colId) {
  if (colId === "status") return [String(item.status || "")];
  if (colId === "period") return [item.period ? (item.period.id || "__outside") : "__none"];
  if (colId === "format") return [item.formatId || "__none"];
  if (colId === "assignees") {
    var us = (item.assignees || []).map(function (a) { return a.username; });
    return us.length ? us : ["__none"];
  }
  return [];
}
function colValueLabel(colId, key, items) {
  if (colId === "status") return pdStatusLabel(key);
  if (key === "__none") {
    if (colId === "period") return edt("pd:filter:nodate", "No date");
    if (colId === "format") return edt("pd:filter:noformat", "No format");
    return edt("pd:board:unassigned", "Unassigned");
  }
  if (colId === "period") {
    var hit = (items || []).filter(function (it) { return it.period && (it.period.id || "__outside") === key; })[0];
    return hit ? hit.period.label : key;
  }
  if (colId === "format") return formatLabel(key);
  if (colId === "assignees") {
    var person = null;
    (items || []).forEach(function (it) { (it.assignees || []).forEach(function (a) { if (a.username === key) person = a; }); });
    if (!person) person = (S.board && S.board.directory || []).filter(function (p) { return p.username === key; })[0];
    return person ? person.name : key;
  }
  return key;
}
function filterValues(colId, items) {
  var seen = {}, keys = [];
  (items || []).forEach(function (it) {
    itemFilterKeys(it, colId).forEach(function (k) { if (!seen[k]) { seen[k] = true; keys.push(k); } });
  });
  var rank = function (k) { return k === "__none" ? 2 : (k === "__outside" ? 1 : 0); };
  if (colId === "status") {
    var order = PD_STATUSES.map(function (x) { return x.id; });
    keys.sort(function (a, b) { return order.indexOf(a) - order.indexOf(b); });
  } else if (colId === "period" && settings().periodMode !== "week") {
    var pOrder = (settings().periods || []).map(function (p) { return p.id; });
    keys.sort(function (a, b) { return (rank(a) - rank(b)) || ((pOrder.indexOf(a) === -1 ? 99 : pOrder.indexOf(a)) - (pOrder.indexOf(b) === -1 ? 99 : pOrder.indexOf(b))); });
  } else if (colId === "period") {
    keys.sort(function (a, b) { return (rank(a) - rank(b)) || (parseInt((/(\d+)/.exec(a) || [0, 0])[1], 10) - parseInt((/(\d+)/.exec(b) || [0, 0])[1], 10)); });
  } else if (colId === "format") {
    var fOrder = (settings().formats || []).map(function (f) { return f.id; });
    keys.sort(function (a, b) { return (rank(a) - rank(b)) || ((fOrder.indexOf(a) === -1 ? 99 : fOrder.indexOf(a)) - (fOrder.indexOf(b) === -1 ? 99 : fOrder.indexOf(b))); });
  } else if (colId === "assignees") {
    keys.sort(function (a, b) { return (rank(a) - rank(b)) || colValueLabel(colId, a, items).localeCompare(colValueLabel(colId, b, items)); });
  }
  return keys.map(function (k) { return { key: k, label: colValueLabel(colId, k, items) }; });
}
function itemPassesFilters(item) {
  return Object.keys(PD_FILTERABLE).every(function (colId) {
    if (!filterActive(colId)) return true;
    var ex = filterExcluded(colId);
    return itemFilterKeys(item, colId).some(function (k) { return !ex[k]; });
  });
}
function canStyleBoard() { return !!((S.boot && S.boot.canStyle) || canManage()); }

/* The header menu: one click on a column heading offers that column's filter
   values (Sheets-style) and — for the people who hold the board-style
   capability — the shared highlight for the column, the mockup's own use of
   the same click. It saves through projBoardStyle, exactly as Settings does. */
var HEAD_MENU = null;
function headMenuOutside(ev) { if (HEAD_MENU && !HEAD_MENU.contains(ev.target)) closeHeadMenu(); }
function headMenuKeys(ev) { if (ev.key === "Escape") { ev.preventDefault(); closeHeadMenu(); } }
function closeHeadMenu() {
  if (!HEAD_MENU) return;
  HEAD_MENU.remove(); HEAD_MENU = null;
  document.removeEventListener("pointerdown", headMenuOutside, true);
  document.removeEventListener("keydown", headMenuKeys, true);
}
function openHeadMenu(colId, anchor) {
  if (HEAD_MENU && HEAD_MENU.dataset.col === colId) { closeHeadMenu(); return; }
  closeHeadMenu();
  var d = D();
  var menu = d.h("div", { class: "pd-menu", role: "menu" });
  menu.dataset.col = colId;
  HEAD_MENU = menu;
  fillHeadMenu(menu, colId);
  document.body.appendChild(menu);
  var r = anchor.getBoundingClientRect();
  menu.style.left = Math.max(8, Math.min(r.left, window.innerWidth - 256)) + "px";
  menu.style.top = (r.bottom + 4) + "px";
  document.addEventListener("pointerdown", headMenuOutside, true);
  document.addEventListener("keydown", headMenuKeys, true);
}
function fillHeadMenu(menu, colId) {
  var d = D();
  menu.innerHTML = "";
  if (PD_FILTERABLE[colId]) {
    var items = (S.board && S.board.items) || [];
    var head = d.h("div", { class: "pd-menu-head" });
    head.appendChild(d.h("span", { class: "pd-menu-t", text: edt("pd:menu:filter", "Filter") }));
    if (filterActive(colId)) {
      var clear = d.h("button", { class: "pd-menu-clear", type: "button", text: edt("pd:menu:clear", "Clear filter") });
      clear.addEventListener("click", function () { delete S.colFilters[colId]; drawBoardRows(); fillHeadMenu(menu, colId); });
      head.appendChild(clear);
    }
    menu.appendChild(head);
    var list = d.h("div", { class: "pd-menu-list" });
    filterValues(colId, items).forEach(function (v) {
      var lab = d.h("label", { class: "pd-menu-item" });
      var cbx = d.h("input", { type: "checkbox" });
      cbx.checked = !filterExcluded(colId)[v.key];
      cbx.addEventListener("change", function () {
        var ex = Object.assign({}, filterExcluded(colId));
        if (cbx.checked) delete ex[v.key]; else ex[v.key] = true;
        if (Object.keys(ex).length) S.colFilters[colId] = ex; else delete S.colFilters[colId];
        drawBoardRows();
        fillHeadMenu(menu, colId);
      });
      lab.appendChild(cbx);
      lab.appendChild(d.h("span", { text: v.label }));
      var only = d.h("button", { class: "pd-menu-only", type: "button", text: edt("pd:menu:only", "Show only this") });
      only.addEventListener("click", function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        var all = filterValues(colId, items), ex = {};
        all.forEach(function (o) { if (o.key !== v.key) ex[o.key] = true; });
        if (Object.keys(ex).length) S.colFilters[colId] = ex; else delete S.colFilters[colId];
        drawBoardRows();
        fillHeadMenu(menu, colId);
      });
      lab.appendChild(only);
      list.appendChild(lab);
    });
    if (!list.children.length) list.appendChild(d.h("span", { class: "pd-note", text: edt("pd:menu:novalues", "Nothing to filter yet.") }));
    menu.appendChild(list);
  }
  if (canStyleBoard()) {
    if (PD_FILTERABLE[colId]) menu.appendChild(d.h("div", { class: "pd-menu-div" }));
    menu.appendChild(d.h("span", { class: "pd-menu-t", text: edt("pd:menu:highlight", "Column highlight") }));
    var sw = d.h("div", { class: "pd-menu-swatches" });
    var current = (settings().columnStyles || {})[colId] || "";
    var none = d.h("button", { class: "pd-swatch pd-swatch-none" + (!current ? " on" : ""), type: "button", "aria-label": edt("pd:menu:no-highlight", "No highlight"), text: "—" });
    none.addEventListener("click", function () { saveColumnHighlight(colId, ""); });
    sw.appendChild(none);
    PD_PALETTES.forEach(function (p) {
      var b = d.h("button", { class: "pd-swatch pd-hl-" + p + (current === p ? " on" : ""), type: "button", "aria-label": p });
      b.addEventListener("click", function () { saveColumnHighlight(colId, p); });
      sw.appendChild(b);
    });
    menu.appendChild(sw);
  }
}
function saveColumnHighlight(colId, palette) {
  var styles = Object.assign({}, settings().columnStyles || {});
  if (palette) styles[colId] = palette; else delete styles[colId];
  api("projBoardStyle", { expectedVersion: settings().version, styles: styles }).then(function (r) {
    if (r && r.ok) { toast(edt("pd:toast:saved", "Saved.")); closeHeadMenu(); reload(); }
    else fail(r);
  });
}
function statusSelect(item) {
  var d = D();
  var sel = d.h("select", { class: "pd-status-sel pd-pill pd-tone-" + pdStatusTone(item.status), "aria-label": edt("pd:board:change-status", "Change status") });
  var allowed = canManage() ? ["draft", "waiting", "in-progress", "wait", "cancelled"] : ["draft", "waiting", "in-progress", "wait"];
  var opts = PD_STATUSES.filter(function (x) { return x.id === item.status || allowed.indexOf(x.id) !== -1; });
  opts.forEach(function (x) {
    var o = d.h("option", { value: x.id, text: pdStatusLabel(x.id) });
    if (x.id === item.status) o.selected = true;
    sel.appendChild(o);
  });
  sel.addEventListener("change", function () {
    if (sel.value === item.status) return;
    /* One change at a time (recommendation 14): the select is disabled while its
       saveUpdate runs, so a second change cannot send the version this one is
       already replacing. The repaint that follows the save replaces the select. */
    sel.disabled = true;
    saveUpdate(item, { status: sel.value }, function () { toast(edt("pd:toast:status", "Status saved.")); });
  });
  return sel;
}

/* Inline editing: the input replaces the value; leaving the field saves,
   Escape cancels. A conflict keeps the typed text and says so. */
function startInlineEdit(item, field, host) {
  if (!host) return;
  var d = D();
  var isDate = field === "postDate";
  var input = d.h("input", { class: "pd-inline", type: isDate ? "date" : "text", value: isDate ? (item.postDate || "") : (item[field] || "") });
  /* WF265-16 — the inline editor honours the same caps the server stores by
     (PROJ_LIMITS in netlify/lib/projcore.mjs), so text is met at the keyboard
     instead of being cut silently on save. */
  var PD_INLINE_CAPS = { name: 160, description: 4000, comments: 2000, exampleUrl: 2000, outputUrl: 2000, exampleLabel: 120, outputLabel: 120 };
  if (PD_INLINE_CAPS[field]) input.setAttribute("maxlength", String(PD_INLINE_CAPS[field]));
  host.innerHTML = "";
  host.appendChild(input);
  input.focus();
  if (!isDate) input.select();
  var doneFlag = false;
  function finish(save) {
    if (doneFlag) return;
    doneFlag = true;
    if (!save) { reload(); return; }
    var patch = {};
    patch[field] = isDate ? (input.value || null) : input.value;
    saveUpdate(item, patch, function () { toast(edt("pd:toast:saved", "Saved.")); }, function (r) {
      if (r && r.conflict) { doneFlag = false; toast(r.error); input.focus(); return; }
      /* Any other refusal: the typed value must not sit in the cell looking
         saved. Mark it as not saved and offer the saved value back
         (workflow review 200, item 21). */
      host.innerHTML = "";
      host.appendChild(d.h("span", { class: "pd-inline-bad" },
        d.h("span", { text: input.value }),
        d.h("span", { class: "pd-note", text: " — " + edt("pd:inline:notsaved", "not saved") })));
      host.appendChild(C().button({ kind: "quiet", label: edt("pd:inline:revert", "Revert to the saved value"), onClick: function () { reload(); } }));
    });
  }
  input.addEventListener("blur", function () { finish(true); });
  input.addEventListener("keydown", function (ev) {
    if (ev.key === "Enter") { ev.preventDefault(); input.blur(); }
    if (ev.key === "Escape") { doneFlag = true; reload(); }
  });
}
function saveUpdate(item, fields, onOk, onFail) {
  var payload = Object.assign({ id: item.id, expectedVersion: item.version }, fields || {});
  return api("projItemUpdate", payload).then(function (r) {
    if (r && r.ok) { reload(function () { markChanged(item.id); if (onOk) onOk(r); }); }
    else { fail(r); if (onFail) onFail(r); else reload(); }
    return r;
  });
}

/* A dialog's action button while its call runs (responsiveness audit,
   recommendation 4, 16 November 2026): disabled, aria-busy set, and its working
   word in place of its label. The button comes back whatever the answer is — on
   success the dialog has usually closed and the restore lands on a detached
   node; on a refusal the person can press it again. */
function busyBtn(btn, label, promise) {
  if (!btn) return promise;
  var lbl = btn.querySelector(".lbl");
  var old = lbl ? lbl.textContent : null;
  btn.disabled = true;
  btn.setAttribute("aria-busy", "true");
  if (lbl && label) lbl.textContent = label;
  function back() {
    btn.disabled = false;
    btn.removeAttribute("aria-busy");
    if (lbl && old != null) lbl.textContent = old;
  }
  return promise.then(function (r) { back(); return r; }, function (e) { back(); throw e; });
}

/* The changed row, marked (recommendations 3 and 4): after the repaint, the
   item's cells take the shared pastel-yellow fade and the row is scrolled into
   view, so the reader keeps their place and can see what their click did. A
   change that moved the item into the Posted and Cancelled section opens that
   section first — the mark is the point, and a hidden mark is no mark. */
function markChanged(id) {
  if (!id || !ROOT || S.tab !== "board") return;
  var cells = ROOT.querySelectorAll('[data-item="' + id + '"]');
  if (!cells.length && !S.doneOpen) {
    S.doneOpen = true;
    drawBoardRows();
    cells = ROOT.querySelectorAll('[data-item="' + id + '"]');
  }
  if (!cells.length) return;
  C().flashChange(Array.prototype.slice.call(cells));
  if (cells[0].scrollIntoView) cells[0].scrollIntoView({ block: "nearest" });
}

/* Hover summary: shown only after the configured delay, never instantly. */
var HOVER_EL = null;
function armHover(cell, item) {
  cell.addEventListener("pointerenter", function () {
    var delay = Number(settings().hoverDelayMs);
    if (!Number.isFinite(delay)) delay = 400;
    clearTimeout(S.hoverTimer);
    S.hoverTimer = setTimeout(function () { showHover(cell, item); }, delay);
  });
  cell.addEventListener("pointerleave", function () { clearTimeout(S.hoverTimer); hideHover(); });
}
function showHover(cell, item) {
  hideHover();
  var d = D(), sg = settings();
  var el = d.h("div", { class: "pd-hover" });
  el.appendChild(d.h("div", { class: "pd-hover-t", text: item.name || "" }));
  if (item.description) el.appendChild(d.h("div", { class: "pd-hover-l", text: item.description }));
  /* The complete picture, in the board's own colours (owner, fixes3): every coloured
     element below is the board's own treatment for that field — the status pill, the
     format/category chips with the option's tone, the period tag, the urgency colours,
     and the assignee stack with its role highlights and lead mark. Nothing here uses a
     second palette. A field with no board colour (an unset Category or Format, a date
     outside every period) is plain text, because the board shows it plainly too. */
  var rows = d.h("div", { class: "pd-hover-rows" });
  function hrow(labelKey, label, node) {
    var r = d.h("div", { class: "pd-hover-row" });
    r.appendChild(d.h("span", { class: "pd-hover-k", text: edt(labelKey, label) }));
    r.appendChild(node);
    return r;
  }
  var cat = (sg.categories || []).filter(function (x) { return x.id === item.categoryId; })[0];
  rows.appendChild(hrow("pd:hover:category", "Category", cat
    ? d.h("span", { class: "pd-pill pd-tone-" + (cat.tone || "grey"), text: cat.label })
    : d.h("span", { class: "pd-hover-v", text: item.categoryId ? categoryLabel(item.categoryId) : edt("pd:hover:not-set", "Not set") })));
  var fmat = (sg.formats || []).filter(function (x) { return x.id === item.formatId; })[0];
  rows.appendChild(hrow("pd:hover:format", "Format", fmat
    ? d.h("span", { class: "pd-pill pd-tone-" + (fmat.tone || "grey"), text: fmat.label })
    : d.h("span", { class: "pd-hover-v", text: item.formatId ? formatLabel(item.formatId) : edt("pd:hover:not-set", "Not set") })));
  rows.appendChild(hrow("pd:hover:status", "Status", pdPill(item)));
  rows.appendChild(hrow("pd:hover:period", "Period", item.period && item.period.id
    ? d.h("span", { class: "pd-periodtag pd-tone-" + periodTone(item, sg), text: item.period.label })
    : d.h("span", { class: "pd-hover-v", text: item.period ? item.period.label : "—" })));
  var dateNode = d.h("span", { class: "pd-hover-v" });
  if (item.postDate) {
    dateNode.appendChild(d.h("span", { class: "pd-date", text: fmtPostDate(item) }));
    var urg = pdUrgency(item);
    if (urg) dateNode.appendChild(d.h("span", { class: "pd-urgency " + urg.cls, text: " · " + urg.text }));
  } else dateNode.textContent = "—";
  rows.appendChild(hrow("pd:hover:postdate", "Post Date", dateNode));
  rows.appendChild(hrow("pd:hover:assignees", "Assigned To", avatarStack(item)));
  el.appendChild(rows);
  var lines = [];
  if (item.exampleUrl) lines.push(edt("pd:hover:example", "Example") + ": " + (item.exampleLabel || pdFriendly(item.exampleUrl)));
  if (item.sourceMeta && (item.sourceMeta.flags || []).length) lines.push(edt("pd:hover:flags", "Import notes") + ": " + item.sourceMeta.flags.join(", "));
  lines.forEach(function (t) { el.appendChild(d.h("div", { class: "pd-hover-l", text: t })); });
  document.body.appendChild(el);
  var r = cell.getBoundingClientRect();
  el.style.left = Math.min(r.left, window.innerWidth - 340) + "px";
  el.style.top = (r.bottom + 6) + "px";
  HOVER_EL = el;
}
function hideHover() { if (HOVER_EL) { HOVER_EL.remove(); HOVER_EL = null; } }

function renderBoardInto(host, vm, opts) {
  var d = D();
  opts = opts || {};
  var items = vm.items || [];
  var chosen = opts.setup ? (S.setupCols || chosenColumns()) : chosenColumns();
  var width = Math.max(300, (host.clientWidth || S.width || 1280) - 8);
  var withSelect = !!(opts.board && canManage());
  /* The first-use setup demonstration shows the COMPLETE selected field set (the plan,
     avoidance-of-doubt item 1): it does not apply the live board's responsive hiding.
     The demo table scrolls inside its own frame instead (fixes3). The live board is
     unchanged: it still hides columns rather than scrolling. */
  var cols = opts.setup ? chosen.slice() : visibleColumns(width, chosen, withSelect);
  /* The Name, Next Action and Status tracks can shrink below their fit-test
     widths on a narrow screen (their longest content still fits at the
     floor); the fit test above stays conservative, so the grid never asks
     for more room than the test allowed — it only ever takes less. */
  var grid = (withSelect ? "2.75rem " : "") + "3rem " + cols.map(function (id) {
    if (id === "name") return "minmax(110px, 1.5fr)";
    if (id === "next") return "minmax(140px, 190px)";
    if (id === "status") return "minmax(140px, 170px)";
    if (id === "description" || id === "comments") return "minmax(120px, 1fr)";
    return (pdCol(id).w) + "px";
  }).join(" ");
  var table = d.h("div", { class: "pd-table" + (opts.setup ? " pd-table-setup" : ""), role: "table" });
  table.style.display = "grid";
  table.style.gridTemplateColumns = grid;
  if (!opts.noHead) {
    if (withSelect) {
      /* Select is the first, leftmost column, flush to the board's left edge (owner, fixes2);
         its header carries select-all, as before. */
      var sth = d.h("div", { class: "pd-th pd-th-select", role: "columnheader" });
      var all = d.h("input", { type: "checkbox", class: "pd-rowcheck", "aria-label": edt("pd:board:select-all", "Select all visible items") });
      var visIds0 = items.map(function (it) { return it.id; });
      var selCount0 = visIds0.filter(function (x) { return S.selected[x]; }).length;
      all.checked = !!visIds0.length && selCount0 === visIds0.length;
      all.indeterminate = selCount0 > 0 && selCount0 < visIds0.length;
      all.addEventListener("click", function (ev) { ev.stopPropagation(); });
      all.addEventListener("change", function () {
        visIds0.forEach(function (x) { S.selected[x] = all.checked; });
        drawBoardRows(); drawBulkBar();
      });
      sth.appendChild(all);
      table.appendChild(sth);
    }
    table.appendChild(d.h("div", { class: "pd-th pd-th-tile", role: "columnheader", "aria-hidden": "true" }));
    cols.forEach(function (id) {
      var th = d.h("div", { class: "pd-th pd-c-" + id, role: "columnheader" });
      var hl = vm.settings && vm.settings.columnStyles && vm.settings.columnStyles[id];
      if (hl) th.classList.add("pd-hl-" + hl);
      var label = id === "period" && ((vm.settings || settings()).periodMode === "week") ? edt("pd:col:week", "Week #") : pdCol(id).label;
      if (opts.board && (PD_FILTERABLE[id] || canStyleBoard())) {
        var hb = d.h("button", { class: "pd-th-btn" + (filterActive(id) ? " pd-th-on" : ""), type: "button", "aria-haspopup": "true" });
        hb.appendChild(d.h("span", { text: label }));
        if (filterActive(id)) hb.appendChild(d.h("span", { class: "pd-th-dot", "aria-hidden": "true" }));
        hb.appendChild(d.icon("chev-d"));
        hb.addEventListener("click", function () { openHeadMenu(id, hb); });
        th.appendChild(hb);
      } else {
        th.appendChild(d.h("span", { text: label }));
      }
      table.appendChild(th);
    });
  }
  items.forEach(function (item) {
    if (withSelect) {
      var sc = d.h("div", { class: "pd-cell pd-selectcell", role: "cell", data: { item: item.id } });
      var cb = d.h("input", { type: "checkbox", class: "pd-rowcheck", "aria-label": fmt("pd:board:select-named", "Select {name}", { name: item.name || "" }) });
      cb.checked = !!S.selected[item.id];
      cb.addEventListener("change", function () { S.selected[item.id] = cb.checked; drawBulkBar(); });
      cb.addEventListener("click", function (ev) { ev.stopPropagation(); });
      sc.appendChild(cb);
      table.appendChild(sc);
    }
    var tile = d.h("div", { class: "pd-cell pd-tilecell", role: "cell", data: { item: item.id } });
    tile.appendChild(tileNode(item));
    tile.addEventListener("click", function () { if (!opts.setup) openDetails(item); });
    table.appendChild(tile);
    cols.forEach(function (id) {
      var cell = cellNode(item, id, opts);
      cell.setAttribute("role", "cell");
      /* The row's identity, on every cell (recommendation 3): after a repaint the
         changed item is found by this id and marked — see markChanged. */
      cell.setAttribute("data-item", item.id);
      cell.addEventListener("click", function (ev) {
        if (opts.setup) return;
        if (ev.target.closest("button, a, select, input, textarea, label")) return;
        openDetails(item);
      });
      if (!opts.setup && (id === "name" || id === "period")) armHover(cell, item);
      table.appendChild(cell);
    });
  });
  if (!items.length) {
    var emptyKey = opts.emptyKey || "pd:board:empty", emptyText = opts.emptyText || "Nothing on the board yet.";
    if (opts.board && typeof opts.totalItems === "number" && opts.totalItems === 0 && typeof opts.boardTotal === "number" && opts.boardTotal > 0) { emptyKey = "pd:board:empty-scope"; emptyText = "Nothing is assigned to you yet."; }
    else if (opts.board && anyFilterActive()) { emptyKey = "pd:board:empty-filtered"; emptyText = "No items match these filters."; }
    var empty = d.h("div", { class: "pd-empty", text: edt(emptyKey, emptyText) });
    empty.style.gridColumn = "1 / -1";
    table.appendChild(empty);
  }
  if (opts.setup) {
    /* The frame carries the right-edge fade shown while more of the demonstration
       sits off to the right inside the table's own sideways scroll (setup-fit fix):
       the fade lifts at the scroll end, and the styled scrollbar below is always
       visible while the table can scroll. */
    var frame = d.h("div", { class: "pd-setup-frame" });
    frame.appendChild(table);
    host.appendChild(frame);
    var markScroll = function () {
      var can = table.scrollWidth > table.clientWidth + 1;
      var atEnd = !can || table.scrollLeft >= table.scrollWidth - table.clientWidth - 2;
      frame.classList.toggle("pd-can-scroll", can && !atEnd);
    };
    table.addEventListener("scroll", markScroll, { passive: true });
    markScroll();
  } else {
    host.appendChild(table);
  }
  var foot = d.h("div", { class: "pd-foot" });
  var note = d.h("div", { class: "pd-foot-note" });
  var hidden = chosen.length - cols.length;
  if (hidden > 0) {
    var hline = d.h("div", {});
    hline.appendChild(d.h("span", { text: fmt("pd:foot:hidden", "{n} selected columns hidden for space", { n: hidden }) }));
    if (opts.board) {
      hline.appendChild(document.createTextNode(" · "));
      hline.appendChild(d.h("a", { href: "#/projects/engagement/settings", text: edt("pd:nav:settings", "Settings") }));
    }
    note.appendChild(hline);
  }
  if (opts.board) {
    /* Why the board shows what it shows, said in place: a member's board holds
       only their own assignments (the server sends those items and the whole
       board's count), and the column filters can hide some of what is theirs.
       Each narrowing is named as it applies, with the way back beside it. */
    var scoped = typeof opts.totalItems === "number" ? opts.totalItems : items.length;
    if (typeof opts.boardTotal === "number" && opts.boardTotal > scoped) {
      note.appendChild(d.h("div", { text: fmt("pd:foot:scope", "You see the items assigned to you: {n} of the board's {total} items.", { n: scoped, total: opts.boardTotal }) }));
    }
    /* The counts speak for the whole filtered set (opts.countItems) even when this
       table renders only part of it — the Posted and Cancelled section below the
       board is the rest of the same set, not a second board. */
    var hiddenByFilter = scoped - (opts.countItems || items).length;
    if (hiddenByFilter > 0) {
      var fline = d.h("div", { class: "pd-foot-fline" });
      fline.appendChild(d.h("span", { text: hiddenByFilter === 1 ? edt("pd:foot:filtered-one", "1 item is hidden by the column filters.") : fmt("pd:foot:filtered", "{h} items are hidden by the column filters.", { h: hiddenByFilter }) }));
      var clearBtn = d.h("button", { class: "btn btn-secondary btn-compact", type: "button", text: edt("pd:foot:show-all", "Show everything") });
      clearBtn.addEventListener("click", function () { S.colFilters = {}; drawBoardRows(); });
      fline.appendChild(clearBtn);
      note.appendChild(fline);
    }
  }
  foot.appendChild(note);
  var right = d.h("span", { class: "pd-foot-r" });
  var countItems = opts.countItems || items;
  var active = countItems.filter(function (it) { return it.status !== "posted" && it.status !== "cancelled" && it.status !== "draft"; }).length;
  var review = countItems.filter(function (it) { return it.status === "review"; }).length;
  var counts = fmt("pd:foot:counts", "{n} items · {a} active", { n: countItems.length, a: active });
  if (review) counts += " · " + fmt("pd:foot:review", "{r} in review", { r: review });
  right.appendChild(d.h("span", { text: counts }));
  var legend = d.h("span", { class: "pd-legend" });
  [["pd-urg-overdue", "pd:foot:overdue", "Overdue"], ["pd-urg-today", "pd:foot:today", "Due today"], ["pd-urg-soon", "pd:foot:soon", "Next 7 days"]].forEach(function (L) {
    legend.appendChild(d.h("span", { class: "pd-leg " + L[0], text: "● " + edt(L[1], L[2]) }));
  });
  right.appendChild(legend);
  /* The foot's right end is the counts and the legend. The actions cluster
     (Export, the icon cluster, Add item) sat here briefly on the owner's
     direction of 12 November 2026; his direction of 16 November 2026 puts it
     back in the page header (see drawBoard), so the foot carries counts alone. */
  var footRight = d.h("div", { class: "pd-foot-right" });
  footRight.appendChild(right);
  foot.appendChild(footRight);
  /* The Posted and Cancelled section renders through this same function with
     noFoot set: its header already counts its items, and the board's one foot
     (above it) carries the totals and the legend for the whole set. */
  if (!opts.noFoot) host.appendChild(foot);
  return table;
}

/* ------------------------------------------------------------ page shell */
function page(tab, then) {
  var d = D();
  S.tab = tab || "board";
  var host = d.h("div", { class: "pd-page", data: { slot: "projects" } });
  ROOT = host;
  var wrap = d.h("div", { class: "flow" }, host);
  /* The board takes the full width of the page (owner, 16 November 2026): no
     width cap here, and pages.css lifts the site column's own cap while a
     Project Dashboard page is mounted. */
  S.width = window.innerWidth || 1280;
  /* THE FIRST FRAME IS DRAWN NOW, 4 December 2026. draw() already knows how to stand in for
     data it has not got — the head and the board's skeleton — but nothing called it until
     loadBoard's answer came back, so the page's first paint was an empty host for the whole
     wait, and for ever under a hang (the API call underneath aborts at 30 seconds and the
     callback then draws the failure; the wait itself was the blank). */
  draw();
  loadBoard(function () { draw(); if (then) then(); });
  window.addEventListener("resize", function () {
    var w = ROOT && ROOT.clientWidth;
    if (w && Math.abs(w - S.width) > 24) { S.width = w; if (ROOT && (S.tab === "board" || S.tab === "setup")) draw(); }
  });
  return wrap;
}
function headInto(host, titleKey, titleText, subText) {
  var d = D();
  var head = d.h("div", { class: "pd-head" });
  head.appendChild(d.h("a", { class: "crumb", href: "#/area/engagement", text: edt("pd:crumb:engagement", "Engagement") }));
  head.appendChild(d.h("h1", { text: edt(titleKey, titleText) }));
  if (subText) head.appendChild(d.h("p", { class: "pd-sub", text: subText }));
  host.appendChild(head);
  return head;
}
function navInto(host) {
  var d = D();
  var nav = d.h("div", { class: "pd-nav" });
  var tabs = [["board", "#/projects/engagement", edt("pd:nav:board", "Board")]];
  if (S.boot && S.boot.canRequest) tabs.push(["requests", "#/projects/engagement/requests", edt("pd:nav:requests", "Requests")]);
  /* Metrics and Settings are no longer tabs: they are icons in the board head's
     icon cluster (owner, fixes3). The routes and who can reach them are unchanged. */
  tabs.forEach(function (t) {
    nav.appendChild(d.h("a", { class: "pd-nav-a" + (S.tab === t[0] || (t[0] === "requests" && S.tab === "request-new") ? " on" : ""), href: t[1], text: t[2] }));
  });
  host.appendChild(nav);
}
/* The board's own shell for the sub-pages: the head (crumb, title, any sub-line)
   and, where the page carries it, the nav, seated in the one .card container the
   board head uses, so no sub-page opens on the bare ground. */
function topCardInto(host, titleKey, titleText, subText, withNav) {
  var d = D();
  var top = d.h("div", { class: "card pd-topcard" });
  var head = d.h("div", { class: "pd-head" });
  head.appendChild(d.h("a", { class: "crumb", href: "#/area/engagement", text: edt("pd:crumb:engagement", "Engagement") }));
  head.appendChild(d.h("h1", { text: edt(titleKey, titleText) }));
  if (subText) head.appendChild(d.h("p", { class: "pd-sub", text: subText }));
  top.appendChild(head);
  if (withNav) navInto(top);
  host.appendChild(top);
  return top;
}
/* The board's own skeleton (responsiveness audit, recommendation 8, 16 November
   2026): the table's shape — a header row and several item rows — never the
   generic card. No text, as ever: shape only. */
function boardSkeleton() {
  var d = D();
  var box = d.h("div", { class: "pd-skel", "aria-hidden": "true" });
  var head = d.h("div", { class: "pd-skel-row pd-skel-head" });
  [0, 1, 2, 3].forEach(function () { head.appendChild(d.h("div", { class: "sk sk-line" })); });
  box.appendChild(head);
  for (var i = 0; i < 5; i++) {
    var row = d.h("div", { class: "pd-skel-row" });
    ["w40", "", "w60", "w80"].forEach(function (w) { row.appendChild(d.h("div", { class: "sk sk-line " + w })); });
    box.appendChild(row);
  }
  return box;
}
function draw() {
  if (!ROOT) return;
  var d = D();
  ROOT.innerHTML = "";
  ROOT.classList.remove("pd-page-setup");
  hideHover();
  closeHeadMenu();
  /* THE SHIMMER, NOT THE WORD — 15 November 2026, the skeleton audit. The boot wait printed
     "Loading" as the whole page body; the board-shaped skeleton stands where the board lands. */
  if (!S.boot) { headInto(ROOT, "pd:title", "Project Dashboard"); ROOT.appendChild(boardSkeleton()); return; }
  if (!S.boot.ok) {
    headInto(ROOT, "pd:title", "Project Dashboard");
    ROOT.appendChild(C().errorState({ title: edt("pd:err:title", "Unable to Load"), body: S.boot.error || edt("pd:err:body", "Try again."), onRetry: function () { reload(); } }));
    return;
  }
  if (!S.boot.featureOn) {
    headInto(ROOT, "pd:title", "Project Dashboard");
    var off = d.h("div", { class: "card pd-off" });
    off.appendChild(d.h("p", { text: edt("pd:off:body", "The Project Dashboard is switched off.") }));
    if (S.boot.admin) {
      off.appendChild(C().button({ kind: "quiet", label: edt("pd:off:inspect", "Inspect the saved records"), onClick: function () {
        S.openInspect = true;
        api("projBoard", { inspect: true }).then(function (b) { if (b && b.ok) { S.board = b; draw(); } });
      } }));
    }
    ROOT.appendChild(off);
    if (S.board && S.board.inspected) {
      var ih = d.h("div", { class: "pd-boardhost" });
      ROOT.appendChild(d.h("p", { class: "pd-note", text: edt("pd:off:inspect-note", "Saved records, read-only while the dashboard is off.") }));
      ROOT.appendChild(ih);
      renderBoardInto(ih, { items: S.board.items || [], settings: settings() }, { setup: true });
    }
    return;
  }
  if (!S.boot.boardOn) {
    headInto(ROOT, "pd:title", "Project Dashboard");
    ROOT.appendChild(d.h("div", { class: "card pd-off" }, d.h("p", { text: edt("pd:off:board", "This board is off. A Project Dashboard manager can turn it on in Project Settings.") })));
    return;
  }
  if (!S.board) {
    headInto(ROOT, "pd:title", "Project Dashboard");
    if (S.error) ROOT.appendChild(d.h("p", { class: "pd-load", text: S.error }));
    else ROOT.appendChild(boardSkeleton());
    return;
  }
  if (S.tab === "setup") { drawSetup(); return; }
  if (S.tab === "board") drawBoard();
  else if (S.tab === "settings") drawSettings();
  else if (S.tab === "requests") drawRequests();
  else if (S.tab === "request-new") drawRequestNew();
  else if (S.tab === "metrics") drawMetrics();
}

/* ----------------------------------------------------------------- board */
/* One calm header, as in the approved mockup: the title block on the left and
   the tabs under it, and then the sheet. The actions — Export, the Columns /
   Metrics / Settings icon cluster and Add item — sit in the page header, at
   the title row's right (owner, 16 November 2026, superseding his direction of
   12 November 2026 that seated them in the sheet's foot). There is no toolbar
   row — no search (the owner's direction: Ctrl+F serves) and no filter
   dropdowns (the column headers carry the filters). The bulk bar exists only
   while rows are ticked. Posted and Cancelled items sit in a collapsed section
   at the bottom of the board (owner, 16 November 2026). */
/* ------------------------------------------------ the agenda export
   Export asks the server for the finished text and its HTML flavour — the
   server scopes both to what this viewer may see — copies them, and confirms
   in a popup showing the exact text. Rich-text paste targets use the HTML;
   plain-text targets keep the text exactly as shown. Where rich copy is not
   supported, the plain text is copied on its own. A failed copy is said
   plainly, and the text sits in a box the reader can select and copy by
   hand; a copy is never claimed that did not happen. "Change for this copy…"
   re-asks the server with one-off choices held in this popup only: they
   persist nowhere and never touch the saved settings in Board Settings. */
function writeClipboardText(text, html) {
  if (!window.navigator || !window.navigator.clipboard || typeof window.navigator.clipboard.writeText !== "function") return Promise.resolve(false);
  var clipboard = window.navigator.clipboard;
  function writePlain() {
    return clipboard.writeText(text).then(function () { return true; }, function () { return false; });
  }
  if (!html || typeof ClipboardItem !== "function" || typeof clipboard.write !== "function") return writePlain();
  var item;
  try {
    item = new ClipboardItem({
      "text/plain": new Blob([text], { type: "text/plain" }),
      "text/html": new Blob([html], { type: "text/html" }),
    });
  } catch (e) { return writePlain(); }
  return clipboard.write([item]).then(function () { return true; }, function () { return writePlain(); });
}
function openExport(btn) {
  /* The button says the work while the export is prepared (recommendation 7). */
  busyBtn(btn, edt("pd:busy:preparing", "Preparing…"), api("projExport", {})).then(function (r) {
    if (!r || !r.ok || !r.export) { fail(r); return; }
    var exp = r.export;
    writeClipboardText(exp.text, exp.html).then(function (copied) { showExportPopup(exp, copied); });
  });
}
function showExportPopup(exp, copied) {
  var d = D();
  var current = exp;
  var body = d.h("div", { class: "pd-export" });
  var status = d.h("p", { class: "pd-note", role: "status" });
  var preview = d.h("textarea", { class: "pd-input pd-export-preview", rows: "10", readonly: "readonly", "aria-label": edt("pd:export:preview-label", "Export text") });
  function sayStatus() {
    status.textContent = copied
      ? (current.count
          ? fmt("pd:export:copied", "Copied — {n} items for {week}", { n: current.count, week: current.range.label })
          : fmt("pd:export:copied-empty", "Copied — nothing is being worked on for {week}", { week: current.range.label }))
      : edt("pd:export:failed", "Copy did not work. The text is in the box below — select it and copy it yourself.");
  }
  sayStatus();
  body.appendChild(status);
  preview.value = current.text;
  body.appendChild(preview);
  var options = d.h("div", { class: "pd-export-options" });
  options.style.display = "none";
  var rangeSel = d.h("select", { class: "pd-input", "aria-label": edt("pd:export:range", "Which week or period") });
  (current.choices || []).forEach(function (ch) {
    var o = d.h("option", { value: ch.key, text: ch.label });
    if (ch.key === "current") o.selected = true;
    rangeSel.appendChild(o);
  });
  options.appendChild(fieldRow(edt("pd:export:range", "Which week or period"), rangeSel));
  var fieldChecks = {};
  PD_EXPORT_FIELDS.forEach(function (f) {
    var lab = d.h("label", { class: "pd-setup-col" });
    var cb = d.h("input", { type: "checkbox" });
    cb.checked = current.fields.indexOf(f.id) !== -1;
    if (f.id === "name") { cb.checked = true; cb.disabled = true; }
    fieldChecks[f.id] = cb.checked;
    cb.addEventListener("change", function () { fieldChecks[f.id] = cb.checked; });
    lab.appendChild(cb); lab.appendChild(d.h("span", { text: edt("pd:export:field:" + f.id, f.label) }));
    options.appendChild(lab);
  });
  options.appendChild(C().button({ kind: "primary", label: edt("pd:export:copy-with", "Copy with these settings"), onClick: function (ev) {
    var fields = PD_EXPORT_FIELDS.filter(function (f) { return fieldChecks[f.id]; }).map(function (f) { return f.id; });
    busyBtn(ev.currentTarget, edt("pd:busy:preparing", "Preparing…"), api("projExport", { range: rangeSel.value, fields: fields })).then(function (r) {
      if (!r || !r.ok || !r.export) { fail(r); return; }
      current = r.export;
      preview.value = current.text;
      writeClipboardText(current.text, current.html).then(function (okCopy) { copied = okCopy; sayStatus(); if (!okCopy) { preview.focus(); preview.select(); } });
    });
  } }));
  body.appendChild(options);
  var foot = d.h("div", { class: "pd-dfoot" });
  foot.appendChild(C().button({ kind: "quiet", label: edt("pd:export:change", "Change for this copy…"), onClick: function () {
    options.style.display = options.style.display === "none" ? "" : "none";
  } }));
  foot.appendChild(C().button({ kind: "primary", label: edt("pd:export:copy-again", "Copy again"), onClick: function () {
    writeClipboardText(current.text, current.html).then(function (okCopy) { copied = okCopy; sayStatus(); if (!okCopy) { preview.focus(); preview.select(); } });
  } }));
  var dlg = C().dialog({ title: edt("pd:export:title", "Agenda export"), body: body, foot: foot, size: "lg" });
  dlg.open();
}
function drawBoard() {
  var d = D();
  /* The top of the board sits in Connect's existing .card container (components.css — the one
     card every section uses, solid --surface-card), so the page's dotted paper ground never
     shows through the board's head (owner, fixes2). No new container idiom. */
  var top = d.h("div", { class: "card pd-topcard" });
  var head = d.h("div", { class: "pd-head pd-head-row" });
  var main = d.h("div", { class: "pd-head-main" });
  main.appendChild(d.h("a", { class: "crumb", href: "#/area/engagement", text: edt("pd:crumb:engagement", "Engagement") }));
  main.appendChild(d.h("h1", { text: edt("pd:title", "Project Dashboard") }));
  /* No helper line under the board title (owner, fixes3): title and controls only. */
  head.appendChild(main);
  var acts = d.h("div", { class: "pd-head-acts" });
  if (S.board.pendingRequests) acts.appendChild(C().button({ kind: "quiet", label: fmt("pd:board:pending", "{n} request(s) waiting", { n: S.board.pendingRequests }), onClick: function () { H().go("#/projects/engagement/requests"); } }));
  acts.appendChild(C().button({ kind: "quiet", label: edt("pd:board:export", "Export"), icon: "copy", onClick: function (ev) { openExport(ev.currentTarget); } }));
  /* One quiet icon cluster (owner, fixes3): Columns, Metrics, Settings — icons only,
     each named by its tooltip and aria-label, each going exactly where it went before. */
  var cluster = d.h("div", { class: "pd-iconcluster" });
  function headIcon(iconName, labelKey, label, tab, onClick) {
    var b = d.h("button", { class: "pd-iconbtn" + (S.tab === tab ? " on" : ""), type: "button", title: edt(labelKey, label), "aria-label": edt(labelKey, label) });
    b.appendChild(d.icon(iconName));
    b.addEventListener("click", onClick);
    return b;
  }
  cluster.appendChild(headIcon("sliders", "pd:board:columns", "Columns", "setup", function () { S.setupCols = null; S.tab = "setup"; draw(); }));
  cluster.appendChild(headIcon("chart", "pd:nav:metrics", "Metrics", "metrics", function () { window.location.hash = "#/projects/engagement/metrics"; }));
  cluster.appendChild(headIcon("gear", "pd:nav:settings", "Settings", "settings", function () { window.location.hash = "#/projects/engagement/settings"; }));
  acts.appendChild(cluster);
  if (canManage()) acts.appendChild(C().button({ kind: "primary", label: edt("pd:board:add", "Add item"), icon: "plus", onClick: function () { openCreate(); } }));
  /* The cluster is the head's (owner, 16 November 2026): it is appended to the
     header row, at the title's right — not handed to the sheet's foot. */
  head.appendChild(acts);
  top.appendChild(head);
  navInto(top);
  ROOT.appendChild(top);
  ROOT.appendChild(d.h("div", { class: "pd-bulk", id: "pd-bulk" }));
  ROOT.appendChild(d.h("div", { class: "pd-boardhost", id: "pd-rows" }));
  drawBoardRows();
  drawBulkBar();
}
function filteredItems() {
  var items = (S.board && S.board.items) || [];
  return items.filter(itemPassesFilters);
}
function drawBoardRows() {
  var host = document.getElementById("pd-rows");
  if (!host || !S.board) return;
  var d = D();
  host.innerHTML = "";
  var items = filteredItems();
  /* Posted and Cancelled move into a collapsed section at the bottom of the
     board (owner, 16 November 2026): the working board holds the work still in
     play, and the finished work is one press away, counted on its header. The
     split is of the filtered set, so a column filter narrows both parts. */
  var active = items.filter(function (it) { return it.status !== "posted" && it.status !== "cancelled"; });
  var done = items.filter(function (it) { return it.status === "posted" || it.status === "cancelled"; });
  var shared = { board: true, countItems: items, totalItems: (S.board.items || []).length, boardTotal: typeof S.board.boardTotal === "number" ? S.board.boardTotal : null };
  if (!active.length && done.length) { shared.emptyKey = "pd:board:empty-active"; shared.emptyText = "Nothing in progress."; }
  renderBoardInto(host, { items: active, settings: settings() }, shared);
  if (done.length) {
    var sec = d.h("div", { class: "pd-done" });
    var toggle = d.h("button", { class: "pd-done-toggle" + (S.doneOpen ? " open" : ""), type: "button", "aria-expanded": S.doneOpen ? "true" : "false" });
    toggle.appendChild(d.icon("chev-d"));
    toggle.appendChild(d.h("span", { text: fmt("pd:board:done-count", "Posted and Cancelled ({n})", { n: done.length }) }));
    toggle.addEventListener("click", function () { S.doneOpen = !S.doneOpen; drawBoardRows(); });
    sec.appendChild(toggle);
    if (S.doneOpen) {
      var doneHost = d.h("div", {});
      sec.appendChild(doneHost);
      renderBoardInto(doneHost, { items: done, settings: settings() }, { board: true, noFoot: true, noHead: true, countItems: done, totalItems: (S.board.items || []).length, boardTotal: shared.boardTotal });
    }
    host.appendChild(sec);
  }
}
function drawBulkBar() {
  var host = document.getElementById("pd-bulk");
  if (!host) return;
  host.innerHTML = "";
  var d = D();
  var ids = canManage() ? Object.keys(S.selected).filter(function (id) { return S.selected[id]; }) : [];
  if (!ids.length) { host.style.display = "none"; return; }
  host.style.display = "";
  host.appendChild(d.h("span", { class: "pd-bulk-n", text: fmt("pd:bulk:n", "{n} selected", { n: ids.length }) }));
  host.appendChild(C().button({ kind: "quiet", label: edt("pd:bulk:assign", "Assign People"), icon: "users", onClick: function () { openBulkAssign(ids); } }));
  host.appendChild(C().button({ kind: "quiet", label: edt("pd:bulk:dates", "Move Post Dates"), icon: "calendar", onClick: function () { openBulkDates(ids); } }));
  host.appendChild(C().button({ kind: "quiet", label: edt("pd:bulk:status", "Change Status"), icon: "check", onClick: function () { openBulkStatus(ids); } }));
  host.appendChild(C().button({ kind: "quiet", label: edt("pd:bulk:clear", "Clear"), icon: "close", onClick: function () { S.selected = {}; drawBoardRows(); drawBulkBar(); } }));
}
function copyText(t) {
  if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t).then(function () { return true; }, function () { return false; });
  return Promise.resolve(false);
}

/* ------------------------------------------------------------ next action */
function nextAction(item, nxKind) {
  if (nxKind === "add-link") openLink(item, false);
  else if (nxKind === "submit") openLink(item, true);
  else if (nxKind === "review" || nxKind === "requester-review") openDetails(item);
  else if (nxKind === "assign") openAssign(item);
  else if (nxKind === "post") {
    api("projPost", { id: item.id }).then(function (r) {
      if (r && r.ok) { toast(edt("pd:toast:posted", "Marked as Posted.")); reload(function () { markChanged(item.id); }); } else fail(r);
    });
  }
}

/* --------------------------------------------------------------- dialogs */
function fieldRow(label, node) {
  var d = D();
  return d.h("div", { class: "pd-frow" }, d.h("label", { class: "pd-flabel", text: label }), node);
}
function textInput(value, attrs) {
  var d = D();
  return d.h("input", Object.assign({ class: "pd-input", type: "text", value: value == null ? "" : value }, attrs || {}));
}
function selectOf(list, value, labelOf) {
  var d = D();
  var sel = d.h("select", { class: "pd-input" });
  sel.appendChild(d.h("option", { value: "", text: "" }));
  (list || []).forEach(function (v) {
    var val = typeof v === "object" ? v.id : v;
    var lab = typeof v === "object" ? (labelOf ? labelOf(v) : v.label) : v;
    var o = d.h("option", { value: val, text: lab });
    if (val === value) o.selected = true;
    sel.appendChild(o);
  });
  return sel;
}
/* Text and confirmation questions run through the board's own dialog
   helper, never the browser's prompt() / confirm()
   (workflow review 200, item 199). */
function pdAskText(title, label, okLabel, onOk) {
  var d = D();
  var body = d.h("div", {});
  var ta = d.h("textarea", { class: "pd-input", rows: 3 });
  body.appendChild(fieldRow(label, ta));
  var foot = d.h("div", { class: "pd-dfoot" });
  var dlg = C().dialog({ title: title, body: body, foot: foot, size: "lg" });
  foot.appendChild(C().button({ kind: "primary", label: okLabel, onClick: function (ev) {
    var v = ta.value.trim();
    if (!v) { ta.focus(); return; }
    onOk(v, dlg, ev.currentTarget);
  } }));
  dlg.open();
  setTimeout(function () { ta.focus(); }, 30);
  return dlg;
}
function pdAskConfirm(title, text, okLabel, onOk) {
  var d = D();
  var body = d.h("div", {});
  body.appendChild(d.h("p", { text: text }));
  var foot = d.h("div", { class: "pd-dfoot" });
  var dlg = C().dialog({ title: title, body: body, foot: foot, size: "lg" });
  foot.appendChild(C().button({ kind: "primary", label: okLabel, onClick: function (ev) { onOk(dlg, ev.currentTarget); } }));
  dlg.open();
  return dlg;
}
function openDetails(item) {
  /* WF265-155: the element on the board that opened Details, kept so a chained
     pop-up (Assign, Edit Link, Override) returns focus to the board, not to a
     button inside the Details pop-up it replaced. */
  var boardEl = (document.activeElement && document.activeElement !== document.body) ? document.activeElement : null;
  if (!boardEl) { try { boardEl = document.querySelector('[data-item="' + item.id + '"]'); } catch (e) { boardEl = null; } }
  var d = D();
  var body = d.h("div", { class: "pd-details" });
  var inReview = item.status === "review" || item.status === "approved";
  if (inReview && item.outputUrl) {
    var call = d.h("div", { class: "pd-callout" });
    call.appendChild(d.h("div", { class: "pd-callout-t", text: edt("pd:details:content", "Content") }));
    call.appendChild(d.h("a", { class: "pd-callout-a", href: item.outputUrl, target: "_blank", rel: "noopener", text: item.outputLabel || pdFriendly(item.outputUrl) || item.outputUrl }));
    body.appendChild(call);
  }
  var rows = [
    ["pd:f:format", "Format", formatLabel(item.formatId)], ["pd:f:category", "Category", categoryLabel(item.categoryId)],
    ["pd:f:postdate", "Post Date", item.postDate ? fmtPostDate(item) : ""], ["pd:f:status", "Status", pdStatusLabel(item.status)],
    ["pd:f:period", "Period", item.period ? item.period.label : ""],
    ["pd:f:description", "Description", item.description], ["pd:f:comments", "Comments", item.comments]
  ];
  rows.forEach(function (r) { if (r[1] === "Status") { body.appendChild(fieldRow(edt(r[0], r[1]), pdPill(item))); return; } if (r[2]) body.appendChild(fieldRow(edt(r[0], r[1]), d.h("span", { text: String(r[2]) }))); });
  if (item.exampleUrl) body.appendChild(fieldRow(edt("pd:f:example", "Example"), d.h("a", { href: item.exampleUrl, target: "_blank", rel: "noopener", text: item.exampleLabel || pdFriendly(item.exampleUrl) || item.exampleUrl })));
  var peopleRow = d.h("div", { class: "pd-people-row" });
  peopleRow.appendChild(avatarStack(item));
  if (canManage()) peopleRow.appendChild(C().button({ kind: "quiet", label: edt("pd:details:assign", "Assign people"), onClick: function () { dlg.close("x"); openAssign(item, boardEl); } }));
  body.appendChild(fieldRow(edt("pd:f:assigned", "Assigned to"), peopleRow));
  if (item.outputLabel && !item.outputUrl) body.appendChild(fieldRow(edt("pd:f:file", "File"), d.h("span", { text: item.outputLabel + " — " + edt("pd:details:nolink", "no link yet") })));
  if (item.sourceMeta && (item.sourceMeta.flags || []).length) body.appendChild(fieldRow(edt("pd:f:flags", "Import notes"), d.h("span", { text: item.sourceMeta.flags.join(", ") })));
  if (item.legacyType || item.legacyContentType) body.appendChild(fieldRow(edt("pd:f:legacy", "Imported as"), d.h("span", { text: [item.legacyContentType, item.legacyType].filter(Boolean).join(" · ") })));
  if (item.status === "posted" && (item.completedAssignees || []).length) {
    var dir = S.board.directory || [];
    var names = item.completedAssignees.map(function (un) { var p = dir.filter(function (x) { return x.username === un; })[0]; return p ? p.name : un; });
    body.appendChild(fieldRow(edt("pd:f:completedby", "Completed by"), d.h("span", { text: names.join(", ") })));
  }
  if (item.requester && item.requester.username) body.appendChild(fieldRow(edt("pd:f:requester", "Requested by"), d.h("span", { text: item.requester.username })));
  var foot = d.h("div", { class: "pd-dfoot" });
  foot.appendChild(C().button({ kind: "quiet", label: edt("pd:details:share", "Copy link"), onClick: function () {
    var link = location.origin + location.pathname + "#/projects/engagement/" + item.id;
    copyText(link).then(function (okCopy) {
      if (okCopy) { toast(edt("pd:toast:link", "Link copied.")); return; }
      var old = body.querySelector(".pd-share-fb"); if (old) old.remove();
      var fb = d.h("p", { class: "pd-share-fb" }, d.h("span", { text: edt("pd:details:copy-by-hand", "Copy this link:") }),
        d.h("input", { type: "text", readonly: "", value: link, "aria-label": edt("pd:details:copy-by-hand", "Copy this link:") }));
      body.appendChild(fb);
      var inp = fb.querySelector("input"); if (inp) { inp.focus(); inp.select(); }
    });
  } }));
  if (canAct(item) && item.outputUrl) foot.appendChild(C().button({ kind: "quiet", label: edt("pd:details:editlink", "Edit link"), onClick: function () { dlg.close("x"); openLink(item, false, boardEl); } }));
  if (item.status === "review" && canManage()) {
    foot.appendChild(C().button({ kind: "primary", label: edt("pd:details:approve", "Approve"), onClick: function (ev) {
      /* The button carries the wait, and the dialog closes only on the server's
         answer (recommendation 4) — a refusal leaves both open to act on. */
      busyBtn(ev.currentTarget, edt("pd:busy:approving", "Approving…"), api("projApprove", { id: item.id })).then(function (r) {
        if (r && r.ok) { toast(edt("pd:toast:approved", "Approved.")); dlg.close("ok"); reload(function () { markChanged(item.id); }); } else fail(r);
      });
    } }));
  }
  if (item.status === "approved") {
    var u = me();
    if (item.requesterReview && item.requesterReview.pending) {
      if (item.requester && u && item.requester.username === u.username) {
        foot.appendChild(C().button({ kind: "primary", label: edt("pd:details:req-approve", "Approve this work"), onClick: function (ev) { requesterDecide(item, "approve", dlg, ev.currentTarget); } }));
        foot.appendChild(C().button({ kind: "quiet", label: edt("pd:details:req-changes", "Request changes"), onClick: function (ev) { requesterDecide(item, "changes", dlg, ev.currentTarget); } }));
      } else {
        body.appendChild(d.h("p", { class: "pd-note", text: edt("pd:details:waiting-requester", "Waiting for the requester to review this work.") }));
        if (canManage()) foot.appendChild(C().button({ kind: "quiet", label: edt("pd:details:override", "Post with an override"), onClick: function () { dlg.close("x"); openOverride(item, boardEl); } }));
      }
    } else if (canManage()) {
      foot.appendChild(C().button({ kind: "primary", label: edt("pd:details:post", "Mark as Posted"), onClick: function (ev) {
        busyBtn(ev.currentTarget, edt("pd:busy:posting", "Posting…"), api("projPost", { id: item.id })).then(function (r) {
          if (r && r.ok) { toast(edt("pd:toast:posted", "Marked as Posted.")); dlg.close("ok"); reload(function () { markChanged(item.id); }); } else fail(r);
        });
      } }));
    }
  }
  if (item.status === "posted" && canManage()) {
    foot.appendChild(C().button({ kind: "quiet", label: edt("pd:details:reopen", "Reopen"), onClick: function (ev) {
      busyBtn(ev.currentTarget, edt("pd:busy:reopening", "Reopening…"), api("projReopen", { id: item.id })).then(function (r) {
        if (r && r.ok) { toast(edt("pd:toast:reopened", "Reopened.")); dlg.close("ok"); reload(function () { markChanged(item.id); }); } else fail(r);
      });
    } }));
  }
  var dlg = C().dialog({ title: item.name || edt("pd:details:title", "Item"), sub: pdStatusLabel(item.status) + (item.postDate ? " · " + fmtPostDate(item) : ""), size: "lg", body: body, foot: foot });
  foot.appendChild(C().button({ kind: "quiet", label: edt("pd:dlg:close", "Close"), onClick: function () { dlg.close("x"); } }));
  dlg.open();
  return dlg;
}
function requesterDecide(item, decision, dlg, btn) {
  if (decision === "changes") {
    pdAskText(edt("pd:details:req-changes", "Request changes"), edt("pd:req:changes-prompt", "Say what needs to change."), edt("pd:details:req-changes", "Request changes"), function (comment, askDlg, askBtn) {
      busyBtn(askBtn, edt("pd:busy:sending", "Sending…"),
        api("projRequesterDecide", { itemId: item.id, decision: "changes", comment: comment })).then(function (r) {
        if (r && r.ok) { toast(edt("pd:toast:req-changes", "Changes requested.")); askDlg.close("ok"); if (dlg) dlg.close("ok"); reload(function () { markChanged(item.id); }); }
        else fail(r);
      });
    });
    return;
  }
  busyBtn(btn, edt("pd:busy:approving", "Approving…"),
    api("projRequesterDecide", { itemId: item.id, decision: "approve", comment: "" })).then(function (r) {
    if (r && r.ok) { toast(edt("pd:toast:req-approved", "Approved. A manager can post it now.")); if (dlg) dlg.close("ok"); reload(function () { markChanged(item.id); }); }
    else fail(r);
  });
}
function openOverride(item, fromEl) {
  var d = D();
  var body = d.h("div", {});
  body.appendChild(d.h("p", { text: edt("pd:override:body", "An override posts Approved work without the requester's review. It never replaces a missing link.") }));
  var foot = d.h("div", { class: "pd-dfoot" });
  var dlg = C().dialog({ title: edt("pd:override:title", "Post with an override"), body: body, foot: foot, size: "lg" });
  foot.appendChild(C().button({ kind: "primary", label: edt("pd:override:post", "Post anyway"), onClick: function (ev) {
    busyBtn(ev.currentTarget, edt("pd:busy:posting", "Posting…"), api("projOverridePost", { id: item.id })).then(function (r) {
      if (r && r.ok) { toast(edt("pd:toast:posted", "Marked as Posted.")); dlg.close("ok"); reload(function () { markChanged(item.id); }); } else fail(r);
    });
  } }));
  foot.appendChild(C().button({ kind: "quiet", label: edt("pd:dlg:close", "Close"), onClick: function () { dlg.close("x"); } }));
  dlg.open(fromEl || undefined);
}
function openLink(item, submitAfter, fromEl) {
  var d = D();
  var body = d.h("div", {});
  var url = textInput(item.outputUrl || "", { type: "url", maxlength: "2000" });
  url.placeholder = "https://";
  var label = textInput(item.outputLabel || "", { maxlength: "120" });
  label.placeholder = edt("pd:link:label-ph", "Label (optional)");
  body.appendChild(fieldRow(edt("pd:link:url", "Link"), url));
  body.appendChild(fieldRow(edt("pd:link:label", "Label"), label));
  var foot = d.h("div", { class: "pd-dfoot" });
  var dlg = C().dialog({ title: edt("pd:link:title", "File link"), body: body, foot: foot, size: "lg" });
  foot.appendChild(C().button({ kind: "quiet", label: edt("pd:link:save", "Save link"), onClick: function (ev) {
    var btn = ev.currentTarget;
    var fields = { outputUrl: url.value, outputLabel: label.value };
    function doSave() {
      busyBtn(btn, edt("pd:busy:saving", "Saving…"), saveUpdate(item, fields, function () { toast(edt("pd:toast:link-saved", "Link saved.")); dlg.close("ok"); }));
    }
    if (item.status === "posted") {
      /* The confirmation stays; it runs through the board's dialog now. */
      pdAskConfirm(edt("pd:link:title", "File link"), edt("pd:link:reopen-confirm", "This work is Posted. Changing its link reopens it for review — continue?"), edt("pd:link:save", "Save link"), function (askDlg) {
        fields.confirmReopen = true;
        askDlg.close("ok");
        doSave();
      });
      return;
    }
    doSave();
  } }));
  foot.appendChild(C().button({ kind: "primary", label: edt("pd:link:submit", "Submit for review"), onClick: function (ev) {
    busyBtn(ev.currentTarget, edt("pd:busy:submitting", "Submitting…"), api("projSubmit", { id: item.id, outputUrl: url.value, outputLabel: label.value })).then(function (r) {
      if (r && r.ok) { toast(edt("pd:toast:submitted", "Submitted for review.")); dlg.close("ok"); reload(function () { markChanged(item.id); }); } else fail(r);
    });
  } }));
  foot.appendChild(C().button({ kind: "quiet", label: edt("pd:dlg:close", "Close"), onClick: function () { dlg.close("x"); } }));
  dlg.open(fromEl || undefined);
  if (submitAfter) setTimeout(function () { url.focus(); }, 30);
}
function peoplePicker(chosen, leadOf, withLead, everyone) {
  var d = D();
  var wrap = d.h("div", {});
  var find = textInput("");
  find.placeholder = edt("pd:assign:find", "Find a person");
  find.setAttribute("aria-label", edt("pd:assign:find", "Find a person"));
  wrap.appendChild(find);
  var list = d.h("div", { class: "pd-people" });
  var rows = [];
  (S.board.directory || []).forEach(function (p) {
    /* Who may be assigned (owner, 16 November 2026): the board's directory marks
       each person assignable or not (Engagement and Executive, plus whoever the
       board's Settings add). Assignment pickers list the assignable — and anyone
       already chosen, so a current assignee can always be taken off again. The
       Settings picker itself passes everyone, since it is where people are
       added. */
    if (!everyone && p.assignable === false && !chosen[p.username]) return;
    var row = d.h("label", { class: "pd-person" });
    row.setAttribute("data-name", String(p.name || "").toLowerCase());
    rows.push(row);
    var cb = d.h("input", { type: "checkbox" });
    cb.checked = !!chosen[p.username];
    cb.addEventListener("change", function () { chosen[p.username] = cb.checked; });
    row.appendChild(cb);
    row.appendChild(d.h("span", { class: "pd-avatar", text: initials(p.name) }));
    row.appendChild(d.h("span", { text: p.name }));
    if (withLead) {
      var lead = d.h("input", { type: "radio", name: "pd-lead", class: "pd-leadpick" });
      lead.checked = leadOf() === p.username;
      lead.title = edt("pd:assign:lead", "Lead");
      lead.addEventListener("change", function () { leadOf(p.username); });
      row.appendChild(lead);
      row.appendChild(d.h("span", { class: "pd-leadlab", text: edt("pd:assign:lead", "Lead") }));
    }
    list.appendChild(row);
  });
  wrap.appendChild(list);
  var none = d.h("p", { class: "pd-note", text: edt("pd:assign:find-none", "No one matches that name.") });
  none.style.display = "none";
  wrap.appendChild(none);
  find.addEventListener("input", function () {
    var q = find.value.trim().toLowerCase();
    var shown = 0;
    rows.forEach(function (row) { var hit = !q || (row.getAttribute("data-name") || "").indexOf(q) !== -1; row.style.display = hit ? "" : "none"; if (hit) shown++; });
    none.style.display = shown ? "none" : "";
  });
  return wrap;
}
function openAssign(item, fromEl) {
  var d = D();
  var body = d.h("div", {});
  var chosen = {};
  var leadUser = (item.assignees || []).filter(function (a) { return a.lead; }).map(function (a) { return a.username; })[0] || null;
  (item.assignees || []).forEach(function (a) { chosen[a.username] = true; });
  body.appendChild(peoplePicker(chosen, function (v) { if (v !== undefined) leadUser = v; return leadUser; }, !!settings().leadOn));
  var foot = d.h("div", { class: "pd-dfoot" });
  var dlg = C().dialog({ title: edt("pd:assign:title", "Assign people"), body: body, foot: foot });
  foot.appendChild(C().button({ kind: "primary", label: edt("pd:assign:save", "Save"), onClick: function (ev) {
    var want = Object.keys(chosen).filter(function (un) { return chosen[un]; }).map(function (un) { return { username: un, lead: un === leadUser }; });
    busyBtn(ev.currentTarget, edt("pd:busy:saving", "Saving…"), api("projAssign", { id: item.id, expectedVersion: item.version, assignees: want })).then(function (r) {
      if (r && r.ok) { toast(edt("pd:toast:assigned", "Assignments saved.")); dlg.close("ok"); reload(function () { markChanged(item.id); }); } else fail(r);
    });
  } }));
  foot.appendChild(C().button({ kind: "quiet", label: edt("pd:dlg:close", "Close"), onClick: function () { dlg.close("x"); } }));
  dlg.open(fromEl || undefined);
}
function openCreate() {
  var d = D();
  var sg = settings();
  var body = d.h("div", {});
  var f = {};
  f.name = textInput("", { maxlength: "160" });
  f.formatId = selectOf(sg.formats || [], "");
  f.categoryId = selectOf(sg.categories || [], "");
  f.postDate = textInput("", { type: "date" });
  f.description = textInput("", { maxlength: "4000" });
  f.exampleUrl = textInput("", { type: "url", maxlength: "2000" });
  /* The board's own required-fields setting, marked and checked here, so the
     dialog agrees with the board's rules before anything is sent
     (workflow review 200, item 59). Name is always required. */
  var reqF = sg.requiredFields || [];
  function reqMark(id) { return (id === "name" || reqF.indexOf(id) !== -1) ? " *" : ""; }
  body.appendChild(fieldRow(edt("pd:f:name", "Name") + reqMark("name"), f.name));
  body.appendChild(fieldRow(edt("pd:f:format", "Format") + reqMark("format"), f.formatId));
  body.appendChild(fieldRow(edt("pd:f:category", "Category") + reqMark("category"), f.categoryId));
  body.appendChild(fieldRow(edt("pd:f:postdate", "Post Date") + reqMark("postDate"), f.postDate));
  body.appendChild(fieldRow(edt("pd:f:description", "Description") + reqMark("description"), f.description));
  body.appendChild(fieldRow(edt("pd:f:example", "Example") + reqMark("example"), f.exampleUrl));
  var err = d.h("p", { class: "pd-note", role: "alert", text: "" });
  body.appendChild(err);
  var foot = d.h("div", { class: "pd-dfoot" });
  var key = newKey();
  var dlg = C().dialog({ title: edt("pd:create:title", "Add item"), body: body, foot: foot, size: "lg" });
  foot.appendChild(C().button({ kind: "primary", label: edt("pd:create:add", "Add item"), onClick: function (ev) {
    var missing = [];
    if (!f.name.value.trim()) missing.push(edt("pd:f:name", "Name"));
    if (reqF.indexOf("format") !== -1 && !f.formatId.value) missing.push(edt("pd:f:format", "Format"));
    if (reqF.indexOf("category") !== -1 && !f.categoryId.value) missing.push(edt("pd:f:category", "Category"));
    if (reqF.indexOf("postDate") !== -1 && !f.postDate.value) missing.push(edt("pd:f:postdate", "Post Date"));
    if (reqF.indexOf("description") !== -1 && !f.description.value.trim()) missing.push(edt("pd:f:description", "Description"));
    if (reqF.indexOf("example") !== -1 && !pdValidUrl(f.exampleUrl.value)) missing.push(edt("pd:f:example", "Example"));
    if (missing.length) { err.textContent = fmt("pd:create:missing", "Missing: {list}.", { list: missing.join(", ") }); return; }
    err.textContent = "";
    busyBtn(ev.currentTarget, edt("pd:busy:adding", "Adding…"), api("projItemCreate", { createKey: key, name: f.name.value, formatId: f.formatId.value, categoryId: f.categoryId.value,
      postDate: f.postDate.value || null, description: f.description.value, exampleUrl: f.exampleUrl.value })).then(function (r) {
      if (r && r.ok) { toast(edt("pd:toast:created", "Item added.")); dlg.close("ok"); reload(function () { markChanged(r.item && r.item.id); }); } else fail(r);
    });
  } }));
  foot.appendChild(C().button({ kind: "quiet", label: edt("pd:dlg:close", "Close"), onClick: function () { dlg.close("x"); } }));
  dlg.open();
}
function bulkProblemText(x) {
  var p = String(x.problem || "");
  if (p === "posted") return edt("pd:bulk:why-posted", "Posted work cannot take this change.");
  if (p === "not-found") return edt("pd:bulk:why-gone", "That item is no longer on the board.");
  if (p === "no-date") return edt("pd:bulk:why-nodate", "It has no Post Date to move.");
  if (p === "transition") return edt("pd:bulk:why-transition", "That status change is not allowed from its current status.");
  if (p.indexOf("missing:") === 0) return fmt("pd:bulk:why-missing", "Missing: {list}.", { list: p.slice(8).split(",").join(", ") });
  return edt("pd:bulk:why-other", "It cannot take that change.");
}
/* A blocked bulk change names the blocked items and why, in the dialog that
   asked for it, before anything closes (workflow review 200, item 61). */
function bulkBlockedInto(host, results) {
  var d = D();
  host.innerHTML = "";
  host.appendChild(d.h("p", { class: "pd-note", text: edt("pd:bulk:blocked", "Unable to Apply. Some items cannot take that change; nothing was changed.") }));
  (results || []).filter(function (x) { return !x.ok; }).forEach(function (x) {
    var item = ((S.board && S.board.items) || []).filter(function (it) { return it.id === x.id; })[0];
    host.appendChild(d.h("p", { text: (item ? item.name : x.id) + " — " + bulkProblemText(x) }));
  });
}
function bulkCall(ids, op, extra, blockedHost) {
  var payload = Object.assign({ ids: ids, op: op }, extra || {});
  function blocked(results) {
    if (blockedHost) bulkBlockedInto(blockedHost, results);
    else toast(edt("pd:bulk:blocked", "Unable to Apply. Some items cannot take that change; nothing was changed."));
  }
  return api("projBulk", Object.assign({ preview: true }, payload)).then(function (prev) {
    if (!prev || !prev.ok) { fail(prev); return false; }
    if ((prev.results || []).some(function (x) { return !x.ok; })) { blocked(prev.results); return false; }
    return api("projBulk", payload).then(function (r) {
      if (r && r.ok) { toast(edt("pd:toast:bulk", "Bulk change applied.")); S.selected = {}; reload(); return true; }
      if (r && r.results && r.results.some(function (x) { return !x.ok; })) blocked(r.results);
      else fail(r);
      return false;
    });
  });
}
function openBulkAssign(ids) {
  var d = D();
  var body = d.h("div", {});
  body.appendChild(d.h("p", { class: "pd-note", text: edt("pd:bulk:assign-replaces", "Save replaces the people on every selected item.") }));
  var chosen = {};
  body.appendChild(peoplePicker(chosen, function () { return null; }, false));
  var warn = d.h("p", { class: "pd-note", role: "alert", text: "" });
  body.appendChild(warn);
  var blockedBox = d.h("div", {});
  body.appendChild(blockedBox);
  var foot = d.h("div", { class: "pd-dfoot" });
  var dlg = C().dialog({ title: edt("pd:bulk:assign", "Assign People"), body: body, foot: foot, size: "lg" });
  var armed = false;
  foot.appendChild(C().button({ kind: "primary", label: edt("pd:assign:save", "Save"), onClick: function (ev) {
    var picked = Object.keys(chosen).filter(function (un) { return chosen[un]; });
    /* An empty picker would clear every assignee on every selected item;
       that takes a second, deliberate press (workflow review 200, item 46). */
    if (!picked.length && !armed) {
      armed = true;
      warn.textContent = edt("pd:bulk:assign-empty", "No one is ticked. Save again to remove everyone from every selected item.");
      return;
    }
    armed = false;
    warn.textContent = "";
    /* The dialog stays open while the preview and the apply run, its button
       carrying the wait, and closes when the work is done (recommendation 5). */
    busyBtn(ev.currentTarget, edt("pd:busy:applying", "Applying…"),
      bulkCall(ids, "assign", { assignees: picked }, blockedBox)
    ).then(function (ok) { if (ok) dlg.close("ok"); });
  } }));
  foot.appendChild(C().button({ kind: "quiet", label: edt("pd:dlg:close", "Close"), onClick: function () { dlg.close("x"); } }));
  dlg.open();
}
function openBulkDates(ids) {
  var d = D();
  var body = d.h("div", {});
  var date = textInput("", { type: "date" });
  var days = textInput("7", { type: "number" });
  body.appendChild(fieldRow(edt("pd:bulk:setdate", "Set every Post Date to"), date));
  body.appendChild(fieldRow(edt("pd:bulk:ordays", "Or move by days"), days));
  /* One field at a time: a set date disables the days field, and a days
     value disables the date field, so the move that happens is the move
     the manager chose (workflow review 200, item 53). */
  function sync() { date.disabled = !!days.value; days.disabled = !!date.value; }
  date.addEventListener("input", sync);
  days.addEventListener("input", sync);
  sync();
  var err = d.h("p", { class: "pd-note", role: "alert", text: "" });
  body.appendChild(err);
  var blockedBox = d.h("div", {});
  body.appendChild(blockedBox);
  var foot = d.h("div", { class: "pd-dfoot" });
  var dlg = C().dialog({ title: edt("pd:bulk:dates", "Move Post Dates"), body: body, foot: foot });
  foot.appendChild(C().button({ kind: "primary", label: edt("pd:bulk:move", "Move"), onClick: function (ev) {
    var n = Number(days.value);
    if (!date.value && (!days.value || !n)) { err.textContent = edt("pd:bulk:days-zero", "Give a number of days other than 0, or set a date."); return; }
    err.textContent = "";
    var extra = date.value ? { postDate: date.value } : { days: n };
    busyBtn(ev.currentTarget, edt("pd:busy:applying", "Applying…"), bulkCall(ids, "move", extra, blockedBox)).then(function (ok) { if (ok) dlg.close("ok"); });
  } }));
  foot.appendChild(C().button({ kind: "quiet", label: edt("pd:dlg:close", "Close"), onClick: function () { dlg.close("x"); } }));
  dlg.open();
}
function openBulkStatus(ids) {
  var d = D();
  var body = d.h("div", {});
  var sel = selectOf(["draft", "waiting", "in-progress", "wait", "cancelled"].map(function (id) { return { id: id, label: pdStatusLabel(id) }; }), "");
  body.appendChild(fieldRow(edt("pd:f:status", "Status"), sel));
  var blockedBox = d.h("div", {});
  body.appendChild(blockedBox);
  var foot = d.h("div", { class: "pd-dfoot" });
  var dlg = C().dialog({ title: edt("pd:bulk:status", "Change Status"), body: body, foot: foot });
  foot.appendChild(C().button({ kind: "primary", label: edt("pd:bulk:change", "Change"), onClick: function (ev) {
    busyBtn(ev.currentTarget, edt("pd:busy:applying", "Applying…"), bulkCall(ids, "status", { status: sel.value }, blockedBox)).then(function (ok) { if (ok) dlg.close("ok"); });
  } }));
  foot.appendChild(C().button({ kind: "quiet", label: edt("pd:dlg:close", "Close"), onClick: function () { dlg.close("x"); } }));
  dlg.open();
}

/* ----------------------------------------------------------------- setup */
/* The fictional board below is drawn by renderBoardInto — the same renderer
   as the live board — so the setup page is a truthful preview of the layout,
   the column widths and the responsive hiding, with invented records only. */
function setupItems() {
  var mk = function (over) {
    var base = { id: "demo", name: "", formatId: "", categoryId: "", postDate: null, status: "draft",
      outputUrl: "", outputLabel: "", description: "", comments: "", exampleUrl: "", exampleLabel: "",
      assignees: [], othersCount: 0, period: { id: "NOV B", label: "NOV B" }, requestId: null, requesterReview: null, sourceMeta: {} };
    Object.keys(over).forEach(function (k) { base[k] = over[k]; });
    return base;
  };
  return [
    mk({ name: "Fall Kickoff Announcement", formatId: "tiktok-reel", categoryId: "pre-event", postDate: "2026-11-14", status: "review", outputUrl: "https://example.org/kickoff", description: "Short video inviting students to the fall kickoff.", assignees: [{ username: "demo1", name: "Demo Member One", photo: "", lead: false }] }),
    mk({ name: "Craft Night Recap", formatId: "insta-post", categoryId: "recap", postDate: "2026-11-16", status: "in-progress", description: "Photo recap of craft night.", assignees: [{ username: "demo2", name: "Demo Member Two", photo: "", lead: false }] }),
    mk({ name: "Sticker Drop Teaser", formatId: "tiktok-reel", categoryId: "marketing", postDate: "2026-11-20", status: "waiting", description: "Teaser for the sticker drop." }),
    mk({ name: "Wellness Week Story", formatId: "insta-story", categoryId: "info", postDate: "2026-11-10", status: "posted", outputUrl: "https://example.org/story", assignees: [{ username: "demo1", name: "Demo Member One", photo: "", lead: false }] })
  ];
}
function defaultColsForMe() {
  var sg = settings();
  return (canManage() ? sg.managerDefaultCols : sg.assigneeDefaultCols) || ["period", "name", "next", "postDate", "status", "file"];
}
function drawSetup() {
  var d = D();
  ROOT.classList.add("pd-page-setup");
  topCardInto(ROOT, "pd:setup:title", "Set up your Project Dashboard view",
    edt("pd:setup:sub", "This example board is invented. Choose the columns you want to see; the board hides the rest on smaller screens without sideways scrolling. Nothing is saved until you press Save."), false);
  if (S.setupCols == null) {
    var pref = (myPrefs().projectView) || {};
    S.setupCols = Array.isArray(pref.cols) && pref.cols.length ? pref.cols.slice() : defaultColsForMe().slice();
  }
  var picks = d.h("div", { class: "pd-setup-cols" });
  PD_COLUMNS.forEach(function (c) {
    if (c.id === "assignees" && !canManage()) return;
    var lab = d.h("label", { class: "pd-setup-col" });
    var cb = d.h("input", { type: "checkbox" });
    cb.checked = c.id === "assignees" ? true : S.setupCols.indexOf(c.id) !== -1;
    cb.disabled = c.id === "name" || c.id === "next" || c.id === "assignees";
    cb.addEventListener("change", function () {
      if (cb.checked) S.setupCols.push(c.id); else S.setupCols = S.setupCols.filter(function (x) { return x !== c.id; });
      draw();
    });
    lab.appendChild(cb);
    lab.appendChild(d.h("span", { text: c.label }));
    picks.appendChild(lab);
  });
  ROOT.appendChild(picks);
  var host = d.h("div", { class: "pd-boardhost" });
  ROOT.appendChild(host);
  renderBoardInto(host, { items: setupItems(), settings: settings() }, { setup: true });
  var bar = d.h("div", { class: "pd-setup-bar" });
  bar.appendChild(C().button({ kind: "primary", label: edt("pd:setup:save", "Save my view"), onClick: function () {
    var cols = PD_PRESERVE.filter(function (id) { return S.setupCols.indexOf(id) !== -1 && id !== "assignees"; });
    api("savePrefObject", { key: "projectView", value: { cols: cols, setupDone: true } }).then(function (r) {
      if (r && r.ok) {
        var u = me(); if (u) { u.prefs = u.prefs || {}; u.prefs.projectView = { cols: cols, setupDone: true }; }
        toast(edt("pd:toast:setup", "Your view is saved."));
        S.tab = "board"; draw();
      } else fail(r);
    });
  } }));
  bar.appendChild(C().button({ kind: "quiet", label: edt("pd:setup:later", "Decide later"), onClick: function () { S.setupSkipped = true; S.tab = "board"; draw(); } }));
  ROOT.appendChild(bar);
}

/* -------------------------------------------------------------- settings */
function drawSettings() {
  var d = D();
  topCardInto(ROOT, "pd:settings:title", "Project Dashboard Settings", null, true);
  var pref = (myPrefs().projectView) || {};
  var card = d.h("div", { class: "card pd-card" });
  card.appendChild(d.h("h2", { text: edt("pd:settings:mine", "My columns") }));
  card.appendChild(d.h("p", { class: "pd-note", text: edt("pd:settings:mine-sub", "Your own column choices. The board still hides columns on small screens so the row never scrolls sideways.") }));
  var chosenMine = {};
  (Array.isArray(pref.cols) && pref.cols.length ? pref.cols : defaultColsForMe()).forEach(function (id) { chosenMine[id] = true; });
  var picks = d.h("div", { class: "pd-setup-cols" });
  PD_COLUMNS.forEach(function (c) {
    if (c.id === "assignees" && !canManage()) return;
    var lab = d.h("label", { class: "pd-setup-col" });
    var cb = d.h("input", { type: "checkbox" });
    cb.checked = c.id === "assignees" ? true : !!chosenMine[c.id];
    cb.disabled = c.id === "name" || c.id === "next" || c.id === "assignees";
    cb.addEventListener("change", function () { chosenMine[c.id] = cb.checked; });
    lab.appendChild(cb); lab.appendChild(d.h("span", { text: c.label }));
    picks.appendChild(lab);
  });
  card.appendChild(picks);
  card.appendChild(C().button({ kind: "primary", label: edt("pd:settings:save-mine", "Save my columns"), onClick: function () {
    var cols = PD_PRESERVE.filter(function (id) { return chosenMine[id] && id !== "assignees"; });
    api("savePrefObject", { key: "projectView", value: { cols: cols, setupDone: true } }).then(function (r) {
      if (r && r.ok) { var u = me(); if (u) { u.prefs = u.prefs || {}; u.prefs.projectView = { cols: cols, setupDone: true }; } toast(edt("pd:toast:saved", "Saved.")); }
      else fail(r);
    });
  } }));
  card.appendChild(C().button({ kind: "quiet", label: edt("pd:settings:redo-setup", "Reopen setup"), onClick: function () { S.setupCols = null; S.tab = "setup"; draw(); } }));
  ROOT.appendChild(card);
  var mgrCard = null;
  if (canManage()) { mgrCard = managerSettingsCard(); ROOT.appendChild(mgrCard); }
  settingsIndexInto(ROOT, card, mgrCard);
}
/* C3 (owner-approved 12 Nov 2026): an "On this page" index for this settings
   page, which is one long scroll of headed sections. The index is read from
   the sections actually rendered — the two cards' h2s and each sub-block's
   h3, in page order — never from a kept list, so it cannot drift from the
   page. It is navigation only: no section moves, renames or saves
   differently, and an entry only scrolls its heading into view and focuses
   it (the shell's [tabindex] scroll-margin clears the sticky header). A page
   with a single section — a member's own columns, with no board settings —
   gets no index. */
function settingsIndexInto(host, mineCard, mgrCard) {
  var d = D();
  var heads = [];
  [mineCard, mgrCard].forEach(function (cardEl) {
    if (!cardEl) return;
    for (var i = 0; i < cardEl.children.length; i++) {
      var el = cardEl.children[i];
      if (el.tagName === "H2") heads.push(el);
      else if (el.classList && el.classList.contains("pd-sub-block")) {
        for (var j = 0; j < el.children.length; j++) {
          if (el.children[j].tagName === "H3") { heads.push(el.children[j]); break; }
        }
      }
    }
  });
  if (heads.length < 2) return;
  var box = d.h("div", { class: "card pd-card pd-index" });
  box.appendChild(d.h("h2", { text: edt("pd:settings:on-this-page", "On this page") }));
  var list = d.h("nav", { class: "pd-index-list", "aria-label": edt("pd:settings:on-this-page", "On this page") });
  heads.forEach(function (head, i) {
    if (!head.id) head.id = "pd-sec-" + (i + 1);
    head.tabIndex = -1;
    list.appendChild(C().button({ kind: "quiet", label: head.textContent, onClick: function () {
      try { head.scrollIntoView({ block: "start", behavior: "smooth" }); } catch (e) { head.scrollIntoView(); }
      head.focus({ preventScroll: true });
    } }));
  });
  box.appendChild(list);
  host.insertBefore(box, mineCard);
}
function managerSettingsCard() {
  var d = D();
  var sg = settings();
  var card = d.h("div", { class: "card pd-card" });
  card.appendChild(d.h("h2", { text: edt("pd:settings:board", "Board settings") }));
  card.appendChild(d.h("p", { class: "pd-note", text: edt("pd:settings:board-sub", "Shared by the whole board. Saving needs director access; the master switch lives in Admin › Project Dashboard.") }));
  var form = {};
  function toggle(key, labelKey, label, val) {
    /* The standard switch (components.quickSlider) — pass 5 of the settings audit. The words stay
       in the row's label column, so the switch hides its own label and carries the words as its
       accessible name instead. form[key] stays the input the scoped save reads. */
    var words = edt(labelKey, label);
    var sw = C().quickSlider({ label: words, checked: !!val, hideLabel: true });
    form[key] = sw.querySelector("input");
    card.appendChild(fieldRow(words, sw));
  }
  toggle("enabled", "pd:set:boardon", "Board on", sg.enabled);
  toggle("mailOn", "pd:set:mailon", "Project email", sg.mailOn);
  toggle("leadOn", "pd:set:leadon", "Lead coordination", sg.leadOn);
  var mode = selectOf([{ id: "default", label: edt("pd:set:mode-default", "Engagement directors") }, { id: "explicit", label: edt("pd:set:mode-explicit", "Explicit list") }], sg.managersMode);
  card.appendChild(fieldRow(edt("pd:set:mgrmode", "Managers come from"), mode));
  var mgr = textInput((sg.managerIds || []).join(", "));
  mgr.placeholder = edt("pd:set:mgr-ph", "Explicit managers (usernames, comma separated)");
  card.appendChild(fieldRow(edt("pd:set:managers", "Managers (explicit list)"), mgr));
  var extras = textInput((sg.managerExtras || []).join(", "));
  card.appendChild(fieldRow(edt("pd:set:extras", "Extra managers"), extras));
  var rem = sg.reminders || {};
  var sendHour = textInput(String(rem.sendHour != null ? rem.sendHour : 9), { type: "number" });
  card.appendChild(fieldRow(edt("pd:set:sendhour", "Reminder send hour (Chicago)"), sendHour));
  var weekday = selectOf(["0", "1", "2", "3", "4", "5", "6"].map(function (x) { return { id: x, label: x }; }), String(rem.summaryWeekday != null ? rem.summaryWeekday : 1));
  card.appendChild(fieldRow(edt("pd:set:weekday", "Overdue summary weekday (0 = Sunday)"), weekday));
  var beforeDays = textInput(String(rem.beforeDays != null ? rem.beforeDays : 3), { type: "number" });
  card.appendChild(fieldRow(edt("pd:set:beforedays", "Days before Post Date"), beforeDays));
  /* The reminder toggles the approved mockup shows (fixes3): the settings existed
     server-side from the original build; the form never offered them. */
  toggle("remAssignment", "pd:set:rem-assign", "Email when assigned", rem.assignment !== false);
  toggle("remOnDay", "pd:set:rem-onday", "Reminder on the Post Date", rem.onDay !== false);
  toggle("remOverdue", "pd:set:rem-overdue", "Weekly overdue summary", rem.overdueWeekly !== false);
  var hover = selectOf([0, 200, 400, 600].map(function (x) { return { id: String(x), label: String(x) }; }), String(sg.hoverDelayMs != null ? sg.hoverDelayMs : 400));
  card.appendChild(fieldRow(edt("pd:set:hover", "Hover summary delay (ms)"), hover));
  card.appendChild(C().button({ kind: "primary", label: edt("pd:set:save", "Save board settings"), onClick: function () {
    var patch = { enabled: form.enabled.checked, mailOn: form.mailOn.checked, leadOn: form.leadOn.checked,
      managersMode: mode.value, managerIds: mgr.value.split(",").map(function (x) { return x.trim(); }).filter(Boolean),
      managerExtras: extras.value.split(",").map(function (x) { return x.trim(); }).filter(Boolean),
      reminders: Object.assign({}, rem, { sendHour: Number(sendHour.value), summaryWeekday: Number(weekday.value), beforeDays: Number(beforeDays.value),
        assignment: form.remAssignment.checked, onDay: form.remOnDay.checked, overdueWeekly: form.remOverdue.checked }),
      hoverDelayMs: Number(hover.value) };
    api("adminProjSettings", Object.assign({ expectedVersion: sg.version }, patch)).then(function (r) {
      if (r && r.ok) { toast(edt("pd:toast:saved", "Saved.")); reload(); } else settingsFail(r);
    });
  } }));
  /* Who may be assigned (owner, 16 November 2026): the Directorate of Engagement
     and Executive are assignable by default; this block adds people and whole
     directorates beyond that. It saves through its own scope, like the blocks
     below. A name already on the list stays on it even if the person has left
     the directory — the picker cannot show them, and dropping them silently
     would change assignments nobody asked about. */
  var asg = d.h("div", { class: "pd-sub-block" });
  asg.appendChild(d.h("h3", { text: edt("pd:set:assignable", "Assignable people") }));
  asg.appendChild(d.h("p", { class: "pd-note", text: edt("pd:set:assignable-sub", "People in the Directorate of Engagement and Executive can always be assigned. Add anyone else here, by name or by directorate.") }));
  var asgChosen = {};
  (sg.assignablePeople || []).forEach(function (un) { asgChosen[un] = true; });
  asg.appendChild(peoplePicker(asgChosen, function () { return null; }, false, true));
  var asgGroups = {};
  (sg.assignableGroups || []).forEach(function (g) { asgGroups[g] = true; });
  var areaIds = [];
  (S.board.directory || []).forEach(function (p) {
    var a = String(p.area || "");
    if (a && a !== "engagement" && a !== "executive" && areaIds.indexOf(a) === -1) areaIds.push(a);
  });
  areaIds.sort();
  areaIds.forEach(function (a) {
    var hit = (sg.directorates || []).filter(function (x) { return String(x).toLowerCase().indexOf(a) === 0; })[0];
    var lab = d.h("label", { class: "pd-setup-col" });
    var cb = d.h("input", { type: "checkbox" });
    cb.checked = !!asgGroups[a];
    cb.addEventListener("change", function () { asgGroups[a] = cb.checked; });
    lab.appendChild(cb);
    lab.appendChild(d.h("span", { text: hit || (a.charAt(0).toUpperCase() + a.slice(1).replace(/_/g, " ")) }));
    asg.appendChild(lab);
  });
  asg.appendChild(C().button({ kind: "quiet", label: edt("pd:set:save-assignable", "Save assignable people"), onClick: function () {
    api("projSettingsScope", { scope: "assignables", expectedVersion: sg.version, patch: {
      assignablePeople: Object.keys(asgChosen).filter(function (un) { return asgChosen[un]; }),
      assignableGroups: Object.keys(asgGroups).filter(function (g) { return asgGroups[g]; })
    } }).then(function (r) {
      if (r && r.ok) { toast(edt("pd:toast:saved", "Saved.")); reload(); } else settingsFail(r);
    });
  } }));
  card.appendChild(asg);
  /* scoped saves: assignee defaults and highlights are separate capabilities */
  var defs = d.h("div", { class: "pd-sub-block" });
  defs.appendChild(d.h("h3", { text: edt("pd:set:defaults", "Assignee default columns") }));
  var defChosen = {};
  (sg.assigneeDefaultCols || []).forEach(function (id) { defChosen[id] = true; });
  PD_COLUMNS.forEach(function (c) {
    if (c.id === "assignees") return;
    var lab = d.h("label", { class: "pd-setup-col" });
    var cb = d.h("input", { type: "checkbox" });
    cb.checked = !!defChosen[c.id];
    cb.addEventListener("change", function () { defChosen[c.id] = cb.checked; });
    lab.appendChild(cb); lab.appendChild(d.h("span", { text: c.label }));
    defs.appendChild(lab);
  });
  defs.appendChild(C().button({ kind: "quiet", label: edt("pd:set:save-defaults", "Save default columns"), onClick: function () {
    api("projAssigneeDefaults", { expectedVersion: sg.version, cols: PD_PRESERVE.filter(function (id) { return defChosen[id]; }) }).then(function (r) {
      if (r && r.ok) { toast(edt("pd:toast:saved", "Saved.")); reload(); } else settingsFail(r);
    });
  } }));
  card.appendChild(defs);
  var exb = d.h("div", { class: "pd-sub-block" });
  exb.appendChild(d.h("h3", { text: edt("pd:set:export", "Agenda export") }));
  exb.appendChild(d.h("p", { class: "pd-note", text: edt("pd:set:export-sub", "What the Export button copies for a meeting agenda. Name is always included.") }));
  var exSet = sg.export || { fields: ["name", "postDate", "assignees", "status"], separator: " - ", heading: true };
  var exChosen = {};
  PD_EXPORT_FIELDS.forEach(function (f) {
    var lab = d.h("label", { class: "pd-setup-col" });
    var cb = d.h("input", { type: "checkbox" });
    cb.checked = (exSet.fields || []).indexOf(f.id) !== -1;
    if (f.id === "name") { cb.checked = true; cb.disabled = true; }
    exChosen[f.id] = cb.checked;
    cb.addEventListener("change", function () { exChosen[f.id] = cb.checked; });
    lab.appendChild(cb); lab.appendChild(d.h("span", { text: edt("pd:export:field:" + f.id, f.label) }));
    exb.appendChild(lab);
  });
  var exSep = d.h("select", { class: "pd-input" });
  PD_EXPORT_SEPARATORS.forEach(function (sep) {
    var o = d.h("option", { value: sep, text: "Fields" + sep + "like" + sep + "this" });
    if (sep === exSet.separator) o.selected = true;
    exSep.appendChild(o);
  });
  exb.appendChild(fieldRow(edt("pd:set:export-separator", "Separator between fields"), exSep));
  var exHeadSw = C().quickSlider({ label: edt("pd:set:export-heading", "Heading line naming the week"), checked: exSet.heading !== false, hideLabel: true });
  var exHead = exHeadSw.querySelector("input");
  exb.appendChild(fieldRow(edt("pd:set:export-heading", "Heading line naming the week"), exHeadSw));
  exb.appendChild(C().button({ kind: "quiet", label: edt("pd:set:save-export", "Save export settings"), onClick: function () {
    var fields = PD_EXPORT_FIELDS.filter(function (f) { return exChosen[f.id]; }).map(function (f) { return f.id; });
    api("projSettingsScope", { scope: "export", expectedVersion: sg.version, patch: { export: { fields: fields, separator: exSep.value, heading: exHead.checked } } }).then(function (r) {
      if (r && r.ok) { toast(edt("pd:toast:saved", "Saved.")); reload(); } else settingsFail(r);
    });
  } }));
  card.appendChild(exb);
  var hl = d.h("div", { class: "pd-sub-block" });
  hl.appendChild(d.h("h3", { text: edt("pd:set:highlights", "Column highlights") }));
  var hlSel = {};
  PD_COLUMNS.forEach(function (c) {
    var sel = selectOf([""].concat(PD_PALETTES).map(function (x) { return { id: x, label: x || "—" }; }), (sg.columnStyles || {})[c.id] || "");
    hlSel[c.id] = sel;
    hl.appendChild(fieldRow(c.label, sel));
  });
  hl.appendChild(C().button({ kind: "quiet", label: edt("pd:set:save-highlights", "Save highlights"), onClick: function () {
    var out = {};
    Object.keys(hlSel).forEach(function (id) { if (hlSel[id].value) out[id] = hlSel[id].value; });
    api("projBoardStyle", { expectedVersion: sg.version, styles: out }).then(function (r) {
      if (r && r.ok) { toast(edt("pd:toast:saved", "Saved.")); reload(); } else settingsFail(r);
    });
  } }));
  card.appendChild(hl);
  var rh = d.h("div", { class: "pd-sub-block" });
  rh.appendChild(d.h("h3", { text: edt("pd:set:role-highlights", "Role highlights") }));
  rh.appendChild(d.h("p", { class: "pd-note", text: edt("pd:set:role-highlights-sub", "People holding a highlighted role are shown in that colour wherever they are assigned on the board. Saved through the same board-style setting as column highlights, by the same people.") }));
  var rhSel = {};
  PD_ROLES.forEach(function (r) {
    var sel = selectOf([""].concat(PD_PALETTES).map(function (x) { return { id: x, label: x || "—" }; }), (sg.roleStyles || {})[r.id] || "");
    rhSel[r.id] = sel;
    rh.appendChild(fieldRow(r.label, sel));
  });
  rh.appendChild(C().button({ kind: "quiet", label: edt("pd:set:save-role-highlights", "Save role highlights"), onClick: function () {
    var out = {};
    Object.keys(rhSel).forEach(function (id) { if (rhSel[id].value) out[id] = rhSel[id].value; });
    api("projBoardStyle", { expectedVersion: sg.version, styles: sg.columnStyles || {}, roleStyles: out }).then(function (r) {
      if (r && r.ok) { toast(edt("pd:toast:saved", "Saved.")); reload(); } else settingsFail(r);
    });
  } }));
  card.appendChild(rh);
  var pc = d.h("div", { class: "pd-sub-block" });
  pc.appendChild(d.h("h3", { text: edt("pd:set:period-colors", "Period colors") }));
  var leg = d.h("div", { class: "pd-period-legend" });
  var legPeriods = sg.periodMode === "week"
    ? [{ id: "week-1", label: "Week 1" }, { id: "week-2", label: "Week 2" }, { id: "week-3", label: "Week 3" }]
    : (sg.periods || []).slice(0, 5);
  legPeriods.forEach(function (p) { leg.appendChild(d.h("span", { class: "pd-periodtag pd-tone-" + periodToneFor(p.id, sg), text: p.label })); });
  if (!legPeriods.length) leg.appendChild(d.h("span", { class: "pd-note", text: edt("pd:set:period-colors-none", "No periods are configured yet.") }));
  pc.appendChild(leg);
  pc.appendChild(d.h("p", { class: "pd-note", text: edt("pd:set:period-colors-sub", "Each period takes the next color in turn, so neighbouring periods are easy to tell apart on the board.") }));
  card.appendChild(pc);
  /* ---- fixes3 settings blocks: editors for the settings the original board had
     that until now lived server-side with no form. Each saves through the existing
     scoped save of the same name (projSettingsScope), under the same permission
     model as every other block in this card; nothing here widens who can save. */
  var TONE_IDS = ["grey", "gold", "blue", "purple", "orange", "teal", "green", "red", "pink"];
  function toneSelect(value, withBlank) {
    var list = (withBlank ? [{ id: "", label: "—" }] : []).concat(TONE_IDS.map(function (t) { return { id: t, label: t }; }));
    return selectOf(list, value || "");
  }
  /* Periods: the pay-period table (or week numbers), straight from the spreadsheet's
     Comm Dashboard Admin definitions. The legend above stays the read-only summary. */
  var per = d.h("div", { class: "pd-sub-block" });
  per.appendChild(d.h("h3", { text: edt("pd:set:periods", "Periods") }));
  per.appendChild(d.h("p", { class: "pd-note", text: edt("pd:set:periods-sub", "The board works out each item's Period from its Post Date. A date outside every period reads n/a. In Week mode the label is a week number counted from the Week 1 start date.") }));
  var perMode = selectOf([{ id: "period", label: edt("pd:set:period-mode-period", "Pay periods") }, { id: "week", label: edt("pd:set:period-mode-week", "Week numbers") }], sg.periodMode || "period");
  per.appendChild(fieldRow(edt("pd:set:period-mode", "Period labels"), perMode));
  var anchor = textInput(sg.weekAnchor || "", { type: "date" });
  per.appendChild(fieldRow(edt("pd:set:week-anchor", "Week 1 starts"), anchor));
  var perRows = d.h("div", { class: "pd-period-rows" });
  var perState = [];
  function addPeriodRow(p) {
    var row = { id: textInput(p.id || ""), start: textInput(p.start || "", { type: "date" }), end: textInput(p.end || "", { type: "date" }) };
    row.id.placeholder = edt("pd:set:period-id-ph", "Period name (e.g. NOV B)");
    var wrap = d.h("div", { class: "pd-period-row" });
    wrap.appendChild(row.id); wrap.appendChild(row.start); wrap.appendChild(row.end);
    var rm = C().button({ kind: "quiet", label: edt("pd:set:remove", "Remove"), onClick: function () { perState = perState.filter(function (x) { return x !== row; }); wrap.remove(); } });
    wrap.appendChild(rm);
    row.wrap = wrap;
    perState.push(row);
    perRows.appendChild(wrap);
  }
  (sg.periods || []).forEach(addPeriodRow);
  per.appendChild(perRows);
  per.appendChild(C().button({ kind: "quiet", label: edt("pd:set:add-period", "Add period"), onClick: function () { addPeriodRow({}); } }));
  per.appendChild(C().button({ kind: "primary", label: edt("pd:set:save-periods", "Save periods"), onClick: function () {
    var periods = perState.map(function (r) { return { id: r.id.value.trim(), start: r.start.value, end: r.end.value }; })
      .filter(function (p) { return p.id && p.start && p.end; });
    scopedSave("periods", { periodMode: perMode.value, periods: periods, weekAnchor: anchor.value });
  } }));
  card.appendChild(per);
  /* Required fields: name is always required; the rest are the board's choice. */
  var reqB = d.h("div", { class: "pd-sub-block" });
  reqB.appendChild(d.h("h3", { text: edt("pd:set:required", "Required fields") }));
  reqB.appendChild(d.h("p", { class: "pd-note", text: edt("pd:set:required-sub", "An item in Draft can still be missing these; it cannot be assigned or moved forward until they are filled in. Name is always required.") }));
  var reqChosen = {};
  (sg.requiredFields || []).forEach(function (f) { reqChosen[f] = true; });
  var reqPicks = d.h("div", { class: "pd-setup-cols" });
  [["postDate", "Post Date"], ["assignees", "Assigned to"], ["format", "Format"], ["category", "Category"], ["description", "Description"], ["example", "Example"]].forEach(function (pair) {
    var lab = d.h("label", { class: "pd-setup-col" });
    var cb = d.h("input", { type: "checkbox" });
    cb.checked = !!reqChosen[pair[0]];
    cb.addEventListener("change", function () { reqChosen[pair[0]] = cb.checked; });
    lab.appendChild(cb); lab.appendChild(d.h("span", { text: pair[1] }));
    reqPicks.appendChild(lab);
  });
  reqB.appendChild(reqPicks);
  reqB.appendChild(C().button({ kind: "quiet", label: edt("pd:set:save-required", "Save required fields"), onClick: function () {
    scopedSave("required", { requiredFields: Object.keys(reqChosen).filter(function (k) { return reqChosen[k]; }) });
  } }));
  card.appendChild(reqB);
  /* Manager default columns: what a manager who has not chosen their own columns sees. */
  var mdc = d.h("div", { class: "pd-sub-block" });
  mdc.appendChild(d.h("h3", { text: edt("pd:set:mgr-cols", "Manager default columns") }));
  var mdcChosen = {};
  (sg.managerDefaultCols || []).forEach(function (id) { mdcChosen[id] = true; });
  var mdcPicks = d.h("div", { class: "pd-setup-cols" });
  PD_COLUMNS.forEach(function (c) {
    var lab = d.h("label", { class: "pd-setup-col" });
    var cb = d.h("input", { type: "checkbox" });
    cb.checked = c.id === "name" || c.id === "next" ? true : !!mdcChosen[c.id];
    cb.disabled = c.id === "name" || c.id === "next";
    cb.addEventListener("change", function () { mdcChosen[c.id] = cb.checked; });
    lab.appendChild(cb); lab.appendChild(d.h("span", { text: c.label }));
    mdcPicks.appendChild(lab);
  });
  mdc.appendChild(mdcPicks);
  mdc.appendChild(C().button({ kind: "quiet", label: edt("pd:set:save-mgr-cols", "Save manager columns"), onClick: function () {
    scopedSave("board", { managerDefaultCols: PD_PRESERVE.filter(function (id) { return mdcChosen[id]; }) });
  } }));
  card.appendChild(mdc);
  /* Metrics visibility: enforcement was already server-side; this is its editor. */
  var met = d.h("div", { class: "pd-sub-block" });
  met.appendChild(d.h("h3", { text: edt("pd:set:metrics-vis", "Metrics visibility") }));
  var metSel = selectOf([
    { id: "managers", label: edt("pd:set:metrics-vis-managers", "Project managers only") },
    { id: "managers-own", label: edt("pd:set:metrics-vis-own", "Project managers + own metrics") },
    { id: "team", label: edt("pd:set:metrics-vis-team", "Whole team") }], sg.metricsVisibility || "managers-own");
  met.appendChild(fieldRow(edt("pd:set:metrics-vis", "Metrics visibility"), metSel));
  met.appendChild(C().button({ kind: "quiet", label: edt("pd:set:save-metrics-vis", "Save metrics visibility"), onClick: function () {
    scopedSave("metrics", { metricsVisibility: metSel.value });
  } }));
  card.appendChild(met);
  /* Requests: directorates, the requester-review override, and the link cap. */
  var rq = d.h("div", { class: "pd-sub-block" });
  rq.appendChild(d.h("h3", { text: edt("pd:set:requests", "Content requests") }));
  var dirTa = d.h("textarea", { class: "pd-input", rows: 5 });
  dirTa.value = (sg.directorates || []).join("\n");
  rq.appendChild(fieldRow(edt("pd:set:directorates", "Directorates (one per line)"), dirTa));
  var rrSel = selectOf([
    { id: "managers", label: edt("pd:set:rr-managers", "Project managers") },
    { id: "admins", label: edt("pd:set:rr-admins", "Site admins") },
    { id: "off", label: edt("pd:set:rr-off", "Off — no override") }], (sg.requesterReview || {}).overrideWho || "managers");
  rq.appendChild(fieldRow(edt("pd:set:rr", "Requester-review override"), rrSel));
  var maxLinks = textInput(String((sg.links || {}).maxPerRequest != null ? sg.links.maxPerRequest : 5), { type: "number" });
  rq.appendChild(fieldRow(edt("pd:set:max-links", "Reference links per request (max)"), maxLinks));
  rq.appendChild(C().button({ kind: "quiet", label: edt("pd:set:save-requests", "Save request settings"), onClick: function () {
    var dirs = dirTa.value.split("\n").map(function (x) { return x.trim(); }).filter(Boolean);
    scopedSave("requests", { directorates: dirs, requesterReview: { overrideWho: rrSel.value } }, function () {
      scopedSave("board", { links: { maxPerRequest: Number(maxLinks.value) } });
    });
  } }));
  card.appendChild(rq);
  /* Formats, categories & status wording: the option lists behind the board's chips.
     Turning an option off hides it from new picks; items already using it keep it. */
  var oc = d.h("div", { class: "pd-sub-block" });
  oc.appendChild(d.h("h3", { text: edt("pd:set:options", "Formats, categories & status wording") }));
  function optEditor(list, addLabelKey, addLabel) {
    var state = [];
    var rowsHost = d.h("div", { class: "pd-period-rows" });
    function addRow(o) {
      var row = { id: o.id || "", other: !!o.other, label: textInput(o.label || ""), tone: toneSelect(o.tone || "grey"), off: d.h("input", { type: "checkbox" }) };
      row.off.checked = !!o.off;
      row.label.placeholder = edt("pd:set:option-label-ph", "Label");
      var wrap = d.h("div", { class: "pd-opt-row" });
      wrap.appendChild(row.label); wrap.appendChild(row.tone);
      var offLab = d.h("label", { class: "pd-setup-col" });
      offLab.appendChild(row.off); offLab.appendChild(d.h("span", { text: edt("pd:set:option-off", "Off") }));
      wrap.appendChild(offLab);
      wrap.appendChild(C().button({ kind: "quiet", label: edt("pd:set:remove", "Remove"), onClick: function () { state = state.filter(function (x) { return x !== row; }); wrap.remove(); } }));
      state.push(row);
      rowsHost.appendChild(wrap);
    }
    (list || []).forEach(addRow);
    var box = d.h("div", {});
    box.appendChild(rowsHost);
    box.appendChild(C().button({ kind: "quiet", label: edt(addLabelKey, addLabel), onClick: function () {
      addRow({ id: "custom-" + Date.now().toString(36) + "-" + state.length, label: "", tone: "grey" });
    } }));
    box.read = function () {
      return state.map(function (r) { return { id: r.id, label: r.label.value.trim(), tone: r.tone.value, off: r.off.checked, other: r.other }; })
        .filter(function (o) { return o.id && o.label; });
    };
    return box;
  }
  oc.appendChild(d.h("h4", { text: edt("pd:set:formats", "Formats") }));
  var fmtEd = optEditor(sg.formats, "pd:set:add-format", "Add format");
  oc.appendChild(fmtEd);
  oc.appendChild(d.h("h4", { text: edt("pd:set:categories", "Categories") }));
  var catEd = optEditor(sg.categories, "pd:set:add-category", "Add category");
  oc.appendChild(catEd);
  oc.appendChild(d.h("h4", { text: edt("pd:set:statuses", "Status wording & colours") }));
  var stRows = {};
  PD_STATUSES.forEach(function (st) {
    var lab = textInput((sg.statusLabels || {})[st.id] || "");
    lab.placeholder = st.label;
    var tone = toneSelect((sg.statusTones || {})[st.id] || "", true);
    stRows[st.id] = { label: lab, tone: tone, defLabel: st.label };
    oc.appendChild(fieldRow(st.label, d.h("span", { class: "pd-opt-row" }, lab, tone)));
  });
  oc.appendChild(C().button({ kind: "primary", label: edt("pd:set:save-options", "Save formats, categories & statuses"), onClick: function () {
    var statusLabels = {}, statusTones = {};
    Object.keys(stRows).forEach(function (id) {
      var v = stRows[id].label.value.trim();
      if (v && v !== stRows[id].defLabel) statusLabels[id] = v;
      if (stRows[id].tone.value) statusTones[id] = stRows[id].tone.value;
    });
    scopedSave("formats", { formats: fmtEd.read(), categories: catEd.read(), statusTones: statusTones, statusLabels: statusLabels });
  } }));
  card.appendChild(oc);
  var guides = d.h("div", { class: "pd-sub-block" });
  guides.appendChild(d.h("h3", { text: edt("pd:set:guides", "Guides") }));
  guides.appendChild(C().button({ kind: "quiet", label: edt("pd:guide:managers", "Change who manages this board"), onClick: function () { openManagerGuide(sg); } }));
  guides.appendChild(C().button({ kind: "quiet", label: edt("pd:guide:reminders", "Set up reminders"), onClick: function () { openReminderGuide(sg); } }));
  card.appendChild(guides);
  return card;
}
function scopedSave(scope, patch, done) {
  api("projSettingsRead", {}).then(function (fresh) {
    var v = fresh && fresh.ok ? fresh.settings.version : settings().version;
    api("projSettingsScope", { scope: scope, expectedVersion: v, patch: patch }).then(function (r) {
      if (r && r.ok) { toast(edt("pd:toast:saved", "Saved.")); reload(); if (done) done(); } else settingsFail(r);
    });
  });
}
function openManagerGuide(sg) {
  var state = { mode: sg.managersMode, ids: (sg.managerIds || []).join(", ") };
  var wiz = C().wizard({ title: edt("pd:guide:managers", "Change who manages this board"), steps: [
    { q: edt("pd:guide:mgr-q1", "How should managers be chosen?"), render: function () {
        var d = D(); var sel = selectOf([{ id: "default", label: "Engagement directors" }, { id: "explicit", label: "Explicit list" }], state.mode);
        sel.addEventListener("change", function () { state.mode = sel.value; });
        return d.h("div", {}, d.h("p", { text: edt("pd:guide:mgr-q1-sub", "The default is the current Engagement directors group. An explicit list names people directly.") }), sel);
      }, validate: function () { return true; } },
    { q: edt("pd:guide:mgr-q2", "Review"), render: function () {
        var d = D();
        var inp = textInput(state.ids);
        inp.placeholder = edt("pd:set:mgr-ph", "Explicit managers (usernames, comma separated)");
        inp.addEventListener("input", function () { state.ids = inp.value; });
        return d.h("div", {}, d.h("p", { text: edt("pd:guide:mgr-q2-sub", "Used only with an explicit list. Saving applies it to the board at once.") }), inp);
      }, validate: function () { return true; } }
  ], onFinish: function (st) {
      scopedSave("managers", { managersMode: st.mode, managerIds: String(st.ids || "").split(",").map(function (x) { return x.trim(); }).filter(Boolean) });
    },
    onFullForm: function () { S.tab = "settings"; draw(); } });
  wiz.open();
}
function openReminderGuide(sg) {
  var rem = sg.reminders || {};
  var state = { sendHour: String(rem.sendHour != null ? rem.sendHour : 9), weekday: String(rem.summaryWeekday != null ? rem.summaryWeekday : 1), beforeDays: String(rem.beforeDays != null ? rem.beforeDays : 3) };
  var wiz = C().wizard({ title: edt("pd:guide:reminders", "Set up reminders"), steps: [
    { q: edt("pd:guide:rem-q1", "When should reminders go out?"), render: function () {
        var d = D();
        var hour = textInput(state.sendHour, { type: "number" });
        hour.addEventListener("input", function () { state.sendHour = hour.value; });
        return d.h("div", {}, d.h("p", { text: edt("pd:guide:rem-q1-sub", "The hour of day in Chicago time. The default is 9 AM.") }), fieldRow(edt("pd:set:sendhour", "Reminder send hour (Chicago)"), hour));
      }, validate: function () { var n = Number(state.sendHour); return Number.isInteger(n) && n >= 0 && n <= 23; } },
    { q: edt("pd:guide:rem-q2", "Review"), render: function () {
        var d = D();
        var wd = selectOf(["0", "1", "2", "3", "4", "5", "6"].map(function (x) { return { id: x, label: x }; }), state.weekday);
        wd.addEventListener("change", function () { state.weekday = wd.value; });
        var bd = textInput(state.beforeDays, { type: "number" });
        bd.addEventListener("input", function () { state.beforeDays = bd.value; });
        return d.h("div", {}, fieldRow(edt("pd:set:weekday", "Overdue summary weekday (0 = Sunday)"), wd), fieldRow(edt("pd:set:beforedays", "Days before Post Date"), bd));
      }, validate: function () { return true; } }
  ], onFinish: function (st) {
      scopedSave("reminders", { reminders: Object.assign({}, rem, { sendHour: Number(st.sendHour), summaryWeekday: Number(st.weekday), beforeDays: Number(st.beforeDays) }) });
    },
    onFullForm: function () { S.tab = "settings"; draw(); } });
  wiz.open();
}

/* -------------------------------------------------------------- requests */
var PD_REQ_FIELDS = [
  ["directorate", "pd:req:directorate", "Directorate", true, "directorate"],
  ["formats", "pd:req:formats", "Formats", true, "formats"],
  ["eventName", "pd:req:eventname", "Event or program name", true, "text"],
  ["eventDate", "pd:req:eventdate", "Event date", false, "text"],
  ["eventTime", "pd:req:eventtime", "Event time", false, "text"],
  ["eventLocation", "pd:req:location", "Event location", false, "text"],
  ["info", "pd:req:info", "Content information", false, "area"],
  ["design", "pd:req:design", "Design requests", false, "area"],
  ["idealPostDate", "pd:req:idealdate", "Ideal Post Date", true, "date"],
  ["hardDeadline", "pd:req:hard", "This date is a hard deadline", true, "bool"],
  ["reviewBeforePosting", "pd:req:review", "Review before posting", true, "bool"],
  ["notes", "pd:req:notes", "Additional notes", false, "area"]
];
function drawRequests() {
  var d = D();
  var reqTop = topCardInto(ROOT, "pd:req:title", "Content Requests", null, true);
  if (S.boot.canRequest) {
    var reqActs = d.h("div", { class: "pd-head-acts" });
    reqActs.appendChild(C().button({ kind: "primary", label: edt("pd:req:new", "New request"), onClick: function () { H().go("#/projects/engagement/requests/new"); } }));
    reqTop.appendChild(reqActs);
  }
  /* Each list paints the board's skeleton where it lands while its read runs,
     and a failed read is shown as a failure — the board's error state, with
     Retry (responsiveness audit, recommendation 6, 16 November 2026). "You have
     not sent a request yet." is painted only for a successful empty read; it
     used to be what a failed read showed, and the inbox's failure showed
     nothing at all. */
  function reqCard(rq, withReview) {
    var card = d.h("div", { class: "card pd-card" });
    card.appendChild(d.h("h3", { text: (rq.answers && rq.answers.eventName) || edt("pd:req:untitled", "Request") }));
    card.appendChild(d.h("p", { class: "pd-note", text: edt("pd:req:state", "State") + ": " + pdRequestStatusLabel(rq.status) + (rq.missingRefWarning ? " · " + edt("pd:req:missing-ref", "a reference file could not be stored") : "") }));
    if (rq.requester) card.appendChild(d.h("p", { class: "pd-note", text: edt("pd:req:from", "From") + ": " + rq.requester }));
    if (rq.returnReason) card.appendChild(d.h("p", { class: "pd-note", text: rq.returnReason }));
    (rq.assets || []).filter(function (a) { return a.state !== "removed"; }).forEach(function (a) { card.appendChild(assetLink(a)); });
    if (withReview) card.appendChild(C().button({ kind: "quiet", label: edt("pd:req:open", "Review proposed rows"), onClick: function () { openProposal(rq); } }));
    return card;
  }
  var mineHost = d.h("div", { class: "pd-req-list" });
  ROOT.appendChild(mineHost);
  loadMine();
  function loadMine() {
    mineHost.innerHTML = "";
    mineHost.appendChild(boardSkeleton());
    api("projMyRequests", {}).then(function (r) {
      if (!ROOT) return;
      mineHost.innerHTML = "";
      if (!r || !r.ok) {
        mineHost.appendChild(C().errorState({ title: edt("pd:err:title", "Unable to Load"), body: (r && r.error) || edt("pd:err:body", "Try again."), onRetry: loadMine }));
        return;
      }
      if ((r.requests || []).length) {
        r.requests.forEach(function (rq) { mineHost.appendChild(reqCard(rq, false)); });
      } else {
        mineHost.appendChild(d.h("div", { class: "pd-empty", text: edt("pd:req:none-mine", "You have not sent a request yet.") }));
      }
    });
  }
  if (canManage()) {
    var inboxHost = d.h("div", { class: "pd-req-inbox" });
    ROOT.appendChild(inboxHost);
    loadInbox();
    function loadInbox() {
      inboxHost.innerHTML = "";
      var inboxWrap = d.h("div", { class: "card pd-card" });
      inboxWrap.appendChild(d.h("h2", { text: edt("pd:req:inbox", "Requests to review") }));
      inboxHost.appendChild(inboxWrap);
      inboxHost.appendChild(boardSkeleton());
      api("projRequestInbox", {}).then(function (r) {
        if (!ROOT) return;
        inboxHost.innerHTML = "";
        var inboxWrap = d.h("div", { class: "card pd-card" });
        inboxWrap.appendChild(d.h("h2", { text: edt("pd:req:inbox", "Requests to review") }));
        inboxHost.appendChild(inboxWrap);
        if (!r || !r.ok) {
          inboxWrap.appendChild(C().errorState({ title: edt("pd:err:title", "Unable to Load"), body: (r && r.error) || edt("pd:err:body", "Try again."), onRetry: loadInbox }));
          return;
        }
        var pendingReqs = (r.requests || []).filter(function (x) { return x.status === "pending"; });
        if (!pendingReqs.length) {
          inboxWrap.appendChild(d.h("div", { class: "pd-empty", text: edt("pd:req:none-waiting", "No requests are waiting.") }));
        }
        pendingReqs.forEach(function (rq) { inboxWrap.appendChild(reqCard(rq, true)); });
      });
    }
  }
}
/* A reference opens through projAssetRead — the scoped path — never a stored raw address
   rendered straight into the page. */
function assetLink(a) {
  var label = (a.label || a.url || "Reference link") + (a.state === "unreachable" ? " — " + edt("pd:req:asset-unreachable", "not a usable address; kept and flagged") : "");
  return C().button({ kind: "quiet", label: label, onClick: function () {
    api("projAssetRead", { assetId: a.id }).then(function (r) {
      if (r && r.ok && r.url) window.open(r.url, "_blank", "noopener");
      else fail(r);
    });
  } });
}
function openProposal(rq) {
  var d = D();
  var sg = settings();
  var body = d.h("div", {});
  body.appendChild(d.h("p", { class: "pd-note", text: edt("pd:req:proposal-sub", "One row per format. Edit the rows, then create the work. No assignment email is sent until people are assigned.") }));
  if (rq.answers) {
    /* Everything the requester was asked, labelled, so the proposal can be
       judged in this dialog (workflow review 200, item 69). */
    var ctx = d.h("div", { class: "pd-req-ctx" });
    var ans = rq.answers;
    function ctxRow(labelKey, label, value) { if (value) ctx.appendChild(fieldRow(edt(labelKey, label), d.h("span", { text: String(value) }))); }
    ctxRow("pd:req:directorate", "Directorate", rq.directorate || ans.directorate);
    ctxRow("pd:req:eventname", "Event or program name", ans.eventName);
    ctxRow("pd:req:formats", "Formats", (ans.formats || []).map(function (fid) { var fh = (sg.formats || []).filter(function (x) { return x.id === fid; })[0]; return fh ? fh.label : fid; }).join(", "));
    ctxRow("pd:req:eventdate", "Event date", ans.eventDate);
    ctxRow("pd:req:eventtime", "Event time", ans.eventTime);
    ctxRow("pd:req:location", "Event location", ans.eventLocation);
    ctxRow("pd:req:info", "Content information", ans.info);
    ctxRow("pd:req:design", "Design requests", ans.design);
    ctxRow("pd:req:idealdate", "Ideal Post Date", ans.idealPostDate);
    ctxRow("pd:req:hard", "This date is a hard deadline", ans.hardDeadline != null ? (ans.hardDeadline ? edt("pd:req:yes", "Yes") : edt("pd:req:no", "No")) : "");
    ctxRow("pd:req:review", "Review before posting", ans.reviewBeforePosting != null ? (ans.reviewBeforePosting ? edt("pd:req:yes", "Yes") : edt("pd:req:no", "No")) : "");
    ctxRow("pd:req:notes", "Additional notes", ans.notes);
    body.appendChild(ctx);
  }
  var rowsHost = d.h("div", {});
  var rows = (rq.proposal || []).map(function (p) { return Object.assign({}, p); });
  var rowPicks = [];
  rows.forEach(function (p) {
    var box = d.h("div", { class: "pd-prop" });
    var name = textInput(p.name, { maxlength: "160" }); name.addEventListener("input", function () { p.name = name.value; });
    var format = selectOf(sg.formats || [], p.formatId); format.addEventListener("change", function () { p.formatId = format.value; p.needsFormat = !format.value; });
    var date = textInput(p.postDate || "", { type: "date" }); date.addEventListener("input", function () { p.postDate = date.value; });
    var cat = selectOf(sg.categories || [], p.categoryId); cat.addEventListener("change", function () { p.categoryId = cat.value; });
    /* Assignees are picked from the board's people, like every other
       assignment on the board — not typed as free-text usernames
       (workflow review 200, item 70). */
    var chosen = {};
    (p.assignees || []).forEach(function (un) { chosen[typeof un === "string" ? un : un.username] = true; });
    var leadUser = p.lead || null;
    var pick = { chosen: chosen, leadOf: function (v) { if (v !== undefined) leadUser = v; return leadUser; } };
    rowPicks.push(pick);
    box.appendChild(fieldRow(edt("pd:f:name", "Name"), name));
    box.appendChild(fieldRow(edt("pd:f:format", "Format"), format));
    box.appendChild(fieldRow(edt("pd:f:postdate", "Post Date"), date));
    box.appendChild(fieldRow(edt("pd:f:category", "Category"), cat));
    box.appendChild(fieldRow(edt("pd:f:assigned", "Assigned to"), peoplePicker(chosen, pick.leadOf, !!settings().leadOn)));
    rowsHost.appendChild(box);
  });
  body.appendChild(rowsHost);
  var version = rq.proposalVersion || 0;
  var foot = d.h("div", { class: "pd-dfoot" });
  var dlg = C().dialog({ title: edt("pd:req:proposal", "Proposed rows"), body: body, foot: foot, size: "lg" });
  function saveRows(then) {
    rows.forEach(function (p, i) {
      p.assignees = Object.keys(rowPicks[i].chosen).filter(function (un) { return rowPicks[i].chosen[un]; });
      p.lead = rowPicks[i].leadOf() || null;
    });
    api("projProposalSave", { requestId: rq.id, expectedVersion: version, proposal: rows }).then(function (r) {
      if (r && r.ok) { version = r.proposalVersion; if (then) then(); }
      else fail(r);
    });
  }
  foot.appendChild(C().button({ kind: "quiet", label: edt("pd:req:save-rows", "Save rows"), onClick: function () { saveRows(function () { toast(edt("pd:toast:saved", "Saved.")); }); } }));
  foot.appendChild(C().button({ kind: "quiet", label: edt("pd:req:return", "Return to requester"), onClick: function () {
    var reason = window.prompt(edt("pd:req:return-note", "Say what the requester should add or change."));
    if (!reason) return;
    api("projRequestReturn", { requestId: rq.id, reason: reason }).then(function (r) {
      if (r && r.ok) { toast(edt("pd:toast:returned", "Returned.")); dlg.close("ok"); draw(); } else fail(r);
    });
  } }));
  foot.appendChild(C().button({ kind: "primary", label: edt("pd:req:create", "Create the work"), onClick: function () {
    saveRows(function () {
      api("projRequestCreate", { requestId: rq.id }).then(function (r2) {
        if (r2 && r2.ok) {
          var made = (r2.items || []).length;
          toast(made > 1 ? edf("pd:toast:created-n", "{n} items added.", { n: made }) : edt("pd:toast:created", "Item added."));
          dlg.close("ok"); H().go("#/projects/engagement");
        }
        /* WF265-12 — a part-way failure names the rows that already became items. */
        else if (r2 && r2.createdBeforeFailure) {
          toast(edf("pd:req:created-part", "{n} items were created before this stopped. {error}", { n: r2.createdBeforeFailure, error: (r2.error || "") }));
        }
        else fail(r2);
      });
    });
  } }));
  foot.appendChild(C().button({ kind: "quiet", label: edt("pd:req:return", "Return to requester"), onClick: function () {
    pdAskText(edt("pd:req:return", "Return to requester"), edt("pd:req:return-note", "Say what the requester should add or change."), edt("pd:req:return", "Return to requester"), function (reason, askDlg, askBtn) {
      busyBtn(askBtn, edt("pd:busy:sending", "Sending…"), api("projRequestReturn", { requestId: rq.id, reason: reason })).then(function (r) {
        if (r && r.ok) { toast(edt("pd:toast:returned", "Returned.")); askDlg.close("ok"); dlg.close("ok"); draw(); } else fail(r);
      });
    });
  } }));
  foot.appendChild(C().button({ kind: "quiet", label: edt("pd:dlg:close", "Close"), onClick: function () { dlg.close("x"); } }));
  dlg.open();
}
function drawRequestNew() {
  var d = D();
  topCardInto(ROOT, "pd:req:new-title", "Request Content", edt("pd:req:new-sub", "A Project Dashboard manager turns each format into one row on the board."), true);
  /* Drafts the requester started and left are offered back first, with a
     Resume for each, before a blank form (workflow review 200, item 198).
     A draft is the server-side request row projRequestBegin created; its
     answers and reference links are still on it. Each also carries a Discard
     (item 198, remainder): projRequestDiscard deletes the requester's own
     draft, and its reference links go with it. */
  api("projMyRequests", {}).then(function (meta0) {
    if (!ROOT) return;
    var drafts = ((meta0 && meta0.requests) || []).filter(function (rq) { return rq.status === "draft"; });
    if (!drafts.length) { startNew(meta0); return; }
    var pick = d.h("div", { class: "card pd-card" });
    pick.appendChild(d.h("h2", { text: edt("pd:req:drafts", "Requests you started") }));
    drafts.forEach(function (rq) {
      var row = d.h("div", { class: "pd-asset-row" });
      var when = rq.updatedAt || rq.createdAt || "";
      row.appendChild(d.h("span", { text: ((rq.answers && rq.answers.eventName) || edt("pd:req:untitled", "Request")) + (when ? " — " + String(when).slice(0, 10) : "") }));
      row.appendChild(C().button({ kind: "quiet", label: edt("pd:req:resume", "Resume"), onClick: function () { pick.remove(); buildForm(rq.id, meta0, rq); } }));
      row.appendChild(C().button({ kind: "quiet", label: edt("pd:req:discard", "Discard"), onClick: function () {
        pdAskConfirm(edt("pd:req:discard", "Discard"), edt("pd:req:discard-confirm", "Discard this draft request? Its reference links go with it. This cannot be undone."), edt("pd:req:discard", "Discard"), function (askDlg, askBtn) {
          busyBtn(askBtn, edt("pd:busy:discarding", "Discarding…"), api("projRequestDiscard", { requestId: rq.id })).then(function (r) {
            if (r && r.ok) { askDlg.close("ok"); toast(edt("pd:toast:discarded", "Discarded.")); row.remove(); if (!pick.querySelector(".pd-asset-row")) { pick.remove(); startNew(meta0); } }
            else fail(r);
          });
        });
      } }));
      pick.appendChild(row);
    });
    pick.appendChild(C().button({ kind: "primary", label: edt("pd:req:new", "New request"), onClick: function () { pick.remove(); startNew(meta0); } }));
    ROOT.appendChild(pick);
  });
  function startNew(meta) {
    api("projRequestBegin", {}).then(function (r) {
      if (!ROOT) return;
      if (!r || !r.ok) { var refCard = d.h("div", { class: "card pd-card" }); refCard.appendChild(d.h("p", { class: "pd-note", text: (r && r.error) || "" })); ROOT.appendChild(refCard); return; }
      buildForm(r.requestId, meta, null);
    });
  }
  function buildForm(requestId, meta, draft) {
    var formats = (meta && meta.formats) || settings().formats || [];
    var directorates = (meta && meta.directorates) || settings().directorates || [];
    var form = d.h("div", { class: "card pd-card" });
    var inputs = {};
    PD_REQ_FIELDS.forEach(function (f) {
      var id = f[0], required = f[3], kind = f[4];
      var node;
      if (kind === "directorate") {
        node = selectOf(directorates.map(function (x) { return { id: x, label: x }; }), "Engagement");
        inputs[id] = { get: function () { return node.value; }, set: function (v) { if (v) node.value = v; } };
      } else if (kind === "formats") {
        node = d.h("div", { class: "pd-formats" });
        var chosen = {};
        var cbRefs = [];
        formats.forEach(function (v) {
          var lab = d.h("label", { class: "pd-setup-col" });
          var cb = d.h("input", { type: "checkbox" });
          cb.addEventListener("change", function () { chosen[v.id] = cb.checked; });
          lab.appendChild(cb); lab.appendChild(d.h("span", { text: v.label }));
          node.appendChild(lab);
          cbRefs.push({ id: v.id, cb: cb });
        });
        inputs[id] = { get: function () { return Object.keys(chosen).filter(function (k) { return chosen[k]; }); },
          set: function (list) { chosen = {}; (list || []).forEach(function (k) { chosen[k] = true; }); cbRefs.forEach(function (r) { r.cb.checked = !!chosen[r.id]; }); } };
      } else if (kind === "bool") {
        var cb2 = d.h("input", { type: "checkbox" });
        if (id === "reviewBeforePosting") cb2.checked = true;
        node = cb2;
        inputs[id] = { get: function () { return cb2.checked; }, set: function (v) { cb2.checked = !!v; } };
      } else if (kind === "area") {
        var ta = d.h("textarea", { class: "pd-input", rows: 3 });
        node = ta;
        inputs[id] = { get: function () { return ta.value; }, set: function (v) { ta.value = v || ""; } };
      } else {
        var inp = textInput("", { type: kind === "date" ? "date" : "text" });
        node = inp;
        inputs[id] = { get: function () { return inp.value; }, set: function (v) { inp.value = v || ""; } };
      }
      form.appendChild(fieldRow(edt(f[1], f[2]) + (required ? " *" : ""), node));
    });
    if (draft && draft.answers) PD_REQ_FIELDS.forEach(function (f) { if (inputs[f[0]].set && draft.answers[f[0]] != null) inputs[f[0]].set(draft.answers[f[0]]); });
    /* References are links the requester provides (owner's decision, 12 November 2026:
       links only — Connect stores the link and its state, never a file). A link that is not
       a usable address is kept and flagged, never discarded. */
    var assets = d.h("div", { class: "pd-assets" });
    assets.appendChild(d.h("h3", { text: edt("pd:req:assets", "Reference links") }));
    assets.appendChild(d.h("p", { class: "pd-note", text: edt("pd:req:assets-note", "Links to anything a designer should see — a document, a folder, last year's piece. A link is a reference, never the finished piece itself.") }));
    var assetList = d.h("div", {});
    assets.appendChild(assetList);
    function addAssetRow(assetId, labelText, state) {
      var row = d.h("div", { class: "pd-asset-row" });
      row.appendChild(d.h("span", { text: labelText + " — " + (state === "linked" ? edt("pd:req:asset-linked", "linked") : edt("pd:req:asset-unreachable", "not a usable address; kept and flagged")) }));
      var rm = C().button({ kind: "quiet", label: edt("pd:req:asset-remove", "Remove"), onClick: function () {
        api("projAssetRemove", { assetId: assetId }).then(function () { row.remove(); });
      } });
      row.appendChild(rm);
      assetList.appendChild(row);
    }
    if (draft) (draft.assets || []).filter(function (a) { return a.state !== "removed"; }).forEach(function (a) { addAssetRow(a.id, a.label || a.url, a.state); });
    var linkUrl = textInput("", { type: "url" });
    var linkLabel = textInput("", {});
    assets.appendChild(fieldRow(edt("pd:req:asset-url", "Link address"), linkUrl));
    assets.appendChild(fieldRow(edt("pd:req:asset-label", "Link label"), linkLabel));
    assets.appendChild(C().button({ kind: "quiet", label: edt("pd:req:asset-add", "Add link"), onClick: function () {
      var url = linkUrl.value.trim();
      if (!url) return;
      var label = linkLabel.value;
      api("projAssetAdd", { requestId: requestId, url: url, label: label }).then(function (r2) {
        if (!r2 || !r2.ok) { fail(r2); return; }
        addAssetRow(r2.assetId, label || url, r2.state);
        linkUrl.value = ""; linkLabel.value = "";
      });
    } }));
    form.appendChild(assets);
    var sendErr = d.h("p", { class: "pd-note", role: "alert", text: "" });
    form.appendChild(sendErr);
    form.appendChild(C().button({ kind: "primary", label: edt("pd:req:send", "Send request"), onClick: function () {
      var answers = {};
      PD_REQ_FIELDS.forEach(function (f) { answers[f[0]] = inputs[f[0]].get(); });
      /* The marked fields are checked here, and the missing ones are named
         beside the form (workflow review 200, item 60). */
      var missing = [];
      PD_REQ_FIELDS.forEach(function (f) {
        if (!f[3]) return;
        var v = answers[f[0]];
        var empty = Array.isArray(v) ? !v.length : (typeof v === "string" ? !v.trim() : v == null);
        if (empty) missing.push(edt(f[1], f[2]));
      });
      if (missing.length) { sendErr.textContent = fmt("pd:req:missing-list", "Missing: {list}.", { list: missing.join(", ") }); return; }
      sendErr.textContent = "";
      api("projRequestSubmit", { requestId: requestId, answers: answers }).then(function (r2) {
        if (r2 && r2.ok) {
          if (r2.missingRefWarning) toast(edt("pd:req:missing-ref", "Sent. A reference link on this request is flagged or was removed; the warning stays on the request."));
          else toast(edt("pd:toast:request-sent", "Request sent."));
          H().go("#/projects/engagement/requests");
        } else fail(r2);
      });
    } }));
    ROOT.appendChild(form);
  }
}

/* --------------------------------------------------------------- metrics */
function drawMetrics() {
  var d = D();
  topCardInto(ROOT, "pd:metrics:title", "Project Dashboard Metrics", null, true);
  /* The posted-date range (the owner's ruling, 12 Nov 2026): two date fields
     and an Apply; the server bounds the completion figures to work that
     reached Posted inside the range and says so in its answer's range echo. */
  var fcard = d.h("div", { class: "card pd-card" });
  fcard.appendChild(d.h("h2", { text: edt("pd:metrics:range-title", "Posted between") }));
  var fromIn = textInput(S.metricsFrom, { type: "date" });
  var toIn = textInput(S.metricsTo, { type: "date" });
  /* One line (one-line audit, 3 December 2026): Posted from, Posted to, Apply, Clear —
     the two dates and the buttons that act on them share the row, the shape Admin ›
     Sign-In Activity's filter row already takes. On a phone the row wraps to two lines. */
  var fbar = d.h("div", { class: "pd-bar pd-metrics-bar" });
  fbar.appendChild(d.h("label", { class: "pd-metrics-f" }, edt("pd:metrics:from", "Posted from"), fromIn));
  fbar.appendChild(d.h("label", { class: "pd-metrics-f" }, edt("pd:metrics:to", "Posted to"), toIn));
  fbar.appendChild(C().button({ kind: "primary", label: edt("pd:metrics:apply", "Apply"), onClick: function () { S.metricsFrom = fromIn.value; S.metricsTo = toIn.value; draw(); } }));
  if (S.metricsFrom || S.metricsTo) fbar.appendChild(C().button({ kind: "quiet", label: edt("pd:metrics:clear", "Clear"), onClick: function () { S.metricsFrom = ""; S.metricsTo = ""; draw(); } }));
  fcard.appendChild(fbar);
  ROOT.appendChild(fcard);
  api("projMetrics", { from: S.metricsFrom, to: S.metricsTo }).then(function (r) {
    if (!ROOT) return;
    if (!r || !r.ok) { ROOT.appendChild(C().errorState({ title: edt("pd:err:title", "Unable to Load"), body: (r && r.error) || edt("pd:err:body", "Try again."), onRetry: function () { draw(); } })); return; }
    var card = d.h("div", { class: "card pd-card" });
    if (r.restricted) {
      card.appendChild(d.h("p", { text: edt("pd:metrics:restricted", "Metrics are limited to Project Dashboard managers.") }));
      ROOT.appendChild(card);
      return;
    }
    var t = r.totals || {};
    if (r.range && (r.range.from || r.range.to)) {
      var rt = r.range.from && r.range.to
        ? fmt("pd:metrics:ranged", "Counting work posted from {from} to {to}.", { from: r.range.from, to: r.range.to })
        : r.range.from
          ? fmt("pd:metrics:ranged-from", "Counting work posted from {from} on.", { from: r.range.from })
          : fmt("pd:metrics:ranged-to", "Counting work posted up to {to}.", { to: r.range.to });
      card.appendChild(d.h("p", { class: "pd-note", text: rt }));
    }
    card.appendChild(d.h("p", { text: fmt("pd:metrics:line", "{completed} posted · {active} active · {overdue} overdue", { completed: t.completed || 0, active: t.active || 0, overdue: t.overdue || 0 }) }));
    if (t.medianDays != null) card.appendChild(d.h("p", { text: fmt("pd:metrics:median", "Median time from assignment to Posted: {days} days", { days: Math.round(t.medianDays * 10) / 10 }) }));
    card.appendChild(d.h("p", { class: "pd-note", text: fmt("pd:metrics:coverage", "Times are known for {withTimes} of {posted} posted items. Cancelled work is excluded, and imported history has no invented times.", { withTimes: (t.durationCoverage || {}).withTimes || 0, posted: (t.durationCoverage || {}).posted || 0 }) }));
    (r.people || []).forEach(function (row) {
      card.appendChild(d.h("div", { class: "pd-metric-row", text: row.name + " — " + row.completed + (row.medianDays != null ? " · " + (Math.round(row.medianDays * 10) / 10) + " days median" : "") }));
    });
    ROOT.appendChild(card);
  });
}

/* ------------------------------------------------------------ admin pane */
function adminPane(pane) {
  var d = D();
  var host = d.h("div", { class: "pd-admin" });
  var state = { boot: null, settings: null };
  function paint() {
    host.innerHTML = "";
    var card = d.h("div", { class: "card pd-card" });
    card.appendChild(d.h("h2", { text: edt("pd:admin:title", "Project Dashboard") }));
    if (!state.boot) { card.appendChild(C().skeleton({ kind: "line", lines: 3 })); host.appendChild(card); return; }
    var on = !!state.boot.featureOn;
    card.appendChild(d.h("p", { text: on ? edt("pd:admin:on", "The Project Dashboard is on.") : edt("pd:admin:off", "The Project Dashboard is off.") }));
    if (H().isSuper && H().isSuper()) {
      card.appendChild(C().button({ kind: on ? "quiet" : "primary", label: on ? edt("pd:admin:turn-off", "Turn off Project Dashboard") : edt("pd:admin:turn-on", "Turn on Project Dashboard"), onClick: function () {
        api("adminProjFeature", { on: !on }).then(function (r) {
          if (r && r.ok) { toast(edt("pd:toast:saved", "Saved.")); load(); } else fail(r);
        });
      } }));
    } else {
      card.appendChild(d.h("p", { class: "pd-note", text: edt("pd:admin:super-note", "Only a super admin can turn the whole dashboard on or off. Project managers cannot.") }));
    }
    host.appendChild(card);
    if (state.settings) {
      var sg = state.settings;
      var b = d.h("div", { class: "card pd-card" });
      b.appendChild(d.h("h2", { text: edt("pd:admin:board", "Engagement board") }));
      /* The Board on switch is edited in one place only: Project Settings, where
         every board setting sits (combine audit, candidate 10, 3 December 2026).
         This card shows the state and links there; it does not save. */
      b.appendChild(d.h("p", { text: sg.enabled ? edt("pd:admin:board-on", "The engagement board is on.") : edt("pd:admin:board-off", "The engagement board is off.") }));
      b.appendChild(C().button({ kind: "quiet", label: edt("pd:admin:open-settings", "Open Project Settings"), onClick: function () { H().go("#/projects/engagement/settings"); } }));
      host.appendChild(b);
      if (on && sg.enabled) {
        var imp = d.h("div", { class: "card pd-card" });
        imp.appendChild(d.h("h2", { text: edt("pd:admin:import", "Import from a spreadsheet") }));
        imp.appendChild(d.h("p", { class: "pd-note", text: edt("pd:admin:import-sub", "Paste CSV text, or import a CSV file. Rows copied straight from a spreadsheet paste in as a table and are read the same way. Nothing is created until you review the counts and confirm. Importing queues no email, and confirming twice cannot duplicate.") }));
        var fileRow = d.h("div", { class: "pd-import-file" });
        var fileIn = d.h("input", { type: "file", class: "ev-file-in", accept: ".csv,text/csv" });
        var fileName = d.h("span", { class: "pd-note", text: "" });
        fileIn.addEventListener("change", function () {
          var f = fileIn.files && fileIn.files[0];
          fileIn.value = "";
          if (!f) return;
          var rd = new FileReader();
          rd.onerror = function () { toast(edt("pd:err:import-file-read", "Unable to read that file. Save it as a CSV file and try again.")); };
          rd.onload = function () {
            /* The file's text becomes the box's text, so a file and a paste take the one preview,
               counts and confirm path — one importer, not two. A leading byte-order mark from a
               spreadsheet export is dropped here, before it can reach a header cell. */
            ta.value = String(rd.result || "").replace(/^\uFEFF/, "");
            fileName.textContent = f.name;
            runPreview();
          };
          rd.readAsText(f);
        });
        fileRow.appendChild(fileIn);
        fileRow.appendChild(C().button({ kind: "quiet", label: edt("pd:admin:import-file", "Import a CSV file"), onClick: function () { fileIn.click(); } }));
        fileRow.appendChild(fileName);
        imp.appendChild(fileRow);
        var ta = d.h("textarea", { class: "pd-import", rows: 8 });
        imp.appendChild(ta);
        var yearRow = d.h("div", { class: "pd-import-year" });
        var year = textInput("2026", { type: "number" });
        yearRow.appendChild(d.h("span", { text: edt("pd:admin:import-year", "Year for dates written without one") }));
        yearRow.appendChild(year);
        imp.appendChild(yearRow);
        var out = d.h("div", { class: "pd-import-out" });
        imp.appendChild(out);
        /* Editing the pasted text after a preview clears the preview and its
           Confirm button, so what is confirmed is always the text now in
           the box (workflow review 200, item 35). A file load sets the
           value directly and previews it itself, so it is unaffected. */
        ta.addEventListener("input", function () { out.innerHTML = ""; });
        function runPreview() {
          api("projImportPreview", { text: ta.value }).then(function (r) {
            out.innerHTML = "";
            if (!r || !r.ok) { fail(r); return; }
            var rp = r.report || {};
            out.appendChild(d.h("p", { text: fmt("pd:import:summary", "{named} records, {skipped} skipped without a name, {urls} with a usable link, {labels} labels without a link", { named: rp.named || 0, skipped: rp.nameless || 0, urls: rp.usableUrls || 0, labels: rp.unlinkedLabels || 0 }) }));
            var byStatus = Object.keys(rp.byStatus || {}).map(function (k) { return pdStatusLabel(k) + " " + rp.byStatus[k]; }).join(" · ");
            if (byStatus) out.appendChild(d.h("p", { class: "pd-note", text: byStatus }));
            if (rp.formatConflicts) out.appendChild(d.h("p", { class: "pd-note", text: fmt("pd:import:conflicts", "{n} row(s) where Content Type and Type disagree — the Format is left for a person to choose.", { n: rp.formatConflicts }) }));
            if (rp.duplicates) out.appendChild(d.h("p", { class: "pd-note", text: fmt("pd:import:duplicates", "{n} row(s) in this file repeat an earlier row exactly.", { n: rp.duplicates }) }));
            if (r.alreadyImported) out.appendChild(d.h("p", { class: "pd-note", text: edt("pd:import:already", "This exact file was already imported. Confirming again adds nothing a second time.") }));
            var sug = Object.keys(r.suggestions || {}).length;
            if (sug) out.appendChild(d.h("p", { class: "pd-note", text: fmt("pd:import:suggestions", "{n} name(s) matched to the directory and will be assigned on import.", { n: sug }) }));
            out.appendChild(C().button({ kind: "primary", label: edt("pd:admin:import-confirm", "Confirm import"), onClick: function () {
              api("projImportConfirm", { batchId: r.batchId, year: Number(year.value) || null, matches: r.suggestions || {} }).then(function (r2) {
                if (r2 && r2.ok) { toast(r2.already ? edt("pd:toast:import-already", "That import was already confirmed.") : fmt("pd:toast:imported", "{n} records imported.", { n: r2.imported || 0 })); out.innerHTML = ""; }
                else fail(r2);
              });
            } }));
          });
        }
        imp.appendChild(C().button({ kind: "quiet", label: edt("pd:admin:import-preview", "Preview import"), onClick: runPreview }));
        host.appendChild(imp);
      }
    }
  }
  function load() {
    api("projectsBoot", {}).then(function (b) {
      state.boot = b && b.ok ? b : { featureOn: false };
      return api("projSettingsRead", {}).then(function (r) {
        state.settings = r && r.ok ? r.settings : null;
        paint();
      });
    });
  }
  load();
  return host;
}

/* --------------------------------------------------------------- exports */
BSI.pages = BSI.pages || {};
BSI.pages.projects = {
  at: function (tab) { return function () { return page(tab || "board"); }; },
  board: function () { return page("board"); },
  one: function (ctx) {
    var id = ctx && ctx.params ? ctx.params.id : "";
    return page("board", function () {
      var item = ((S.board && S.board.items) || []).filter(function (x) { return x.id === id; })[0];
      if (item) { openDetails(item); return; }
      api("projItem", { id: id }).then(function (r) {
        if (r && r.ok && r.item) openDetails(r.item);
        else toast(edt("pd:err:not-found", "That item is no longer on the board."));
      });
    });
  },
  admin: function (pane) { return adminPane(pane); }
};

})(typeof window !== "undefined" ? window : globalThis);
