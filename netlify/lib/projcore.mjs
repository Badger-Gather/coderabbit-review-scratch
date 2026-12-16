/* projcore.mjs — PROJECT DASHBOARD: the domain rules, in one place (PROJECT-DASHBOARD).
 *
 * Pure functions and constants only: no database, no clock of its own (callers pass the board's
 * "today" as a civil date), so the server, the Mock in repo/assets/js/app.js and ops/suite_projects.mjs
 * all hold the same answers. The Mock restates these in its own idiom, as every twin in this repo does;
 * the suite compares the two.
 *
 * THE SHAPE OF THE THING. A board holds a flat row per deliverable. Post Date is the only deadline.
 * The Name is the event/program name only — the format lives in one Format field, never suffixed onto
 * the Name. The stored waiting status keeps its legacy id `waiting`; its display label is Unassigned.
 * Period/Week # is always derived from Post Date, never typed. Category and Description exist on the
 * record and in email even when a view hides them.
 */

export const PROJ_TZ = "America/Chicago";
export const PROJ_FEATURE_KEY = "proj_feature";
export const PROJ_BOARD_KEY = "engagement";
export const PROJ_LIMITS = { name: 160, description: 4000, comments: 2000, url: 2000, label: 120 };

/* ---- workflow stages. Fixed meanings; labels and tones are settings, behaviour is not. ---- */
export const PROJ_STATUSES = [
  { id: "draft",       label: "Draft",       tone: "grey"   },
  { id: "waiting",     label: "Unassigned",  tone: "gold"   },
  { id: "in-progress", label: "In Progress", tone: "blue"   },
  { id: "wait",        label: "Wait",        tone: "purple" },
  { id: "review",      label: "Review",      tone: "orange" },
  { id: "approved",    label: "Approved",    tone: "teal"   },
  { id: "posted",      label: "Posted",      tone: "green"  },
  { id: "cancelled",   label: "Cancelled",   tone: "red"    },
];
export const PROJ_STATUS_IDS = PROJ_STATUSES.map((s) => s.id);
export const PROJ_TERMINAL = ["posted", "cancelled"];
/* Source spellings a spreadsheet export may carry, mapped to the stored id. Both the current label
   and the legacy source spelling of the waiting stage are recognised; nothing is renamed in storage. */
const STATUS_WORDS = {
  "draft": "draft", "": "draft",
  "waiting to be assigned": "waiting", "unassigned": "waiting", "waiting": "waiting",
  "in progress": "in-progress", "in-progress": "in-progress",
  "wait": "wait", "review": "review", "approved": "approved",
  "posted": "posted", "cancelled": "cancelled", "canceled": "cancelled",
};
export function projStatusFromWord(word) {
  const k = String(word == null ? "" : word).trim().toLowerCase().replace(/\s+/g, " ");
  return Object.prototype.hasOwnProperty.call(STATUS_WORDS, k) ? STATUS_WORDS[k] : null;
}
export function projStatusLabel(id, settings) {
  const over = settings && settings.statusLabels && settings.statusLabels[id];
  if (typeof over === "string" && over) return over;
  const s = PROJ_STATUSES.find((x) => x.id === id);
  return s ? s.label : String(id || "");
}

/* ---- columns. `next` is a control, never stored; `name` and `next` are protected. ---- */
export const PROJ_COLUMNS = [
  { id: "period",    label: "Period" },
  { id: "name",      label: "Name",        locked: true },
  { id: "next",      label: "Next Action", locked: true },
  { id: "postDate",  label: "Post Date" },
  { id: "status",    label: "Status" },
  { id: "assignees", label: "Assigned to" },
  { id: "file",      label: "File" },
  { id: "comments",  label: "Comments" },
  { id: "format",    label: "Format" },
  { id: "category",  label: "Category" },
  { id: "description", label: "Description" },
  { id: "example",   label: "Example" },
  { id: "updated",   label: "Last updated" },
];
export const PROJ_COLUMN_IDS = PROJ_COLUMNS.map((c) => c.id);
/* Display/preservation order, highest priority first; responsive hiding drops from the end. */
export const PROJ_COLUMN_ORDER = ["period", "name", "next", "postDate", "status", "assignees", "file", "comments", "format", "category", "description", "example", "updated"];
export const PROJ_MANAGER_DEFAULT_COLS = ["period", "name", "next", "postDate", "status", "assignees", "file", "comments", "format", "updated"];
export const PROJ_ASSIGNEE_DEFAULT_COLS = ["period", "name", "next", "postDate", "status", "file", "updated"];
/* Whole-column highlight registry: validated palette ids only, never arbitrary CSS. */
export const PROJ_PALETTES = [
  { id: "pastel-yellow", label: "Pastel Yellow" }, { id: "pastel-blue", label: "Pastel Blue" },
  { id: "pastel-green", label: "Pastel Green" },   { id: "pastel-pink", label: "Pastel Pink" },
  { id: "pastel-purple", label: "Pastel Purple" }, { id: "bright-red", label: "Bright Red" },
  { id: "bright-blue", label: "Bright Blue" },     { id: "bright-green", label: "Bright Green" },
  { id: "bright-gold", label: "Bright Gold" },     { id: "bright-purple", label: "Bright Purple" },
];
export const PROJ_PALETTE_IDS = PROJ_PALETTES.map((p) => p.id);
/* Responsive hiding drops columns in THIS order, first dropped first (fixes2, owner 12 Nov 2026):
   Assigned to is the LAST droppable column, so assignments stay visible at desktop and at the
   Connect shell width; name and next are locked and never appear here. */
export const PROJ_DROP_ORDER = ["example", "description", "category", "comments", "file", "format", "updated", "period", "postDate", "status", "assignees"];
/* Roles a manager may highlight on the board (fixes2). Ids are the site's own roster kinds
   (orgKindsOf in netlify/lib/org.mjs, twin mpjKinds in the Mock) plus "lead", the item's own
   lead-contact flag. Labels are display only. */
export const PROJ_ROLE_HIGHLIGHTS = [
  { id: "exec", label: "Executive Director" }, { id: "director", label: "Director" },
  { id: "ad", label: "Associate Director" }, { id: "coordinator", label: "Coordinator" },
  { id: "lpf", label: "Lead Peer Facilitator" }, { id: "lead", label: "Lead contact on the item" },
];
export const PROJ_ROLE_HIGHLIGHT_IDS = PROJ_ROLE_HIGHLIGHTS.map((r) => r.id);

/* The agenda export (owner, 12 Nov 2026): the fields an export line may
   carry, in the order lines always use, and the separators a board may pick.
   Name is always carried. The active set is what "currently being worked on"
   means: everything except Draft, Posted and Cancelled. */
export const PROJ_EXPORT_FIELDS = [
  { id: "name", label: "Name" }, { id: "postDate", label: "Post Date" },
  { id: "assignees", label: "Assigned To" }, { id: "status", label: "Status" },
  { id: "format", label: "Format" }, { id: "category", label: "Category" },
  { id: "period", label: "Period" },
];
export const PROJ_EXPORT_FIELD_IDS = PROJ_EXPORT_FIELDS.map((f) => f.id);
export const PROJ_EXPORT_SEPARATORS = [" - ", " · ", " | ", ": "];
export const PROJ_EXPORT_ACTIVE_STATUSES = ["waiting", "in-progress", "wait", "review", "approved"];
const PROJ_EXPORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const PROJ_EXPORT_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
function projExportFieldList(v, fallback) {
  const want = new Set(Array.isArray(v) ? v.map(String) : []);
  const out = PROJ_EXPORT_FIELD_IDS.filter((id) => want.has(id));
  if (!out.includes("name")) out.unshift("name");
  return out.length > 1 || want.has("name") ? out : fallback.slice();
}
/* The saved export settings, with any one-off overrides laid over them. An
   override is read for this call only; nothing here writes anywhere. */
export function projExportConfig(overrides, settings) {
  const base = (settings && settings.export) || projDefaultSettings().export;
  const o = isObj(overrides) ? overrides : {};
  return {
    fields: projExportFieldList(o.fields !== undefined ? o.fields : base.fields, base.fields),
    separator: PROJ_EXPORT_SEPARATORS.includes(o.separator) ? o.separator
      : (PROJ_EXPORT_SEPARATORS.includes(base.separator) ? base.separator : " - "),
    heading: typeof o.heading === "boolean" ? o.heading : base.heading !== false,
  };
}
function projExportParts(ymd) {
  const c = projCivil(ymd); if (!c) return null;
  const parts = c.split("-").map(Number);
  return { y: parts[0], m: parts[1], d: parts[2] };
}
function projExportDateShort(ymd) {
  const c = projExportParts(ymd); if (!c) return "";
  return `${PROJ_EXPORT_DAYS[new Date(Date.UTC(c.y, c.m - 1, c.d)).getUTCDay()]}, ${PROJ_EXPORT_MONTHS[c.m - 1]} ${c.d}`;
}
function projExportRangeDates(start, end) {
  const a = projExportParts(start), b = projExportParts(end);
  if (!a || !b) return "";
  if (a.y === b.y && a.m === b.m) return `${PROJ_EXPORT_MONTHS[a.m - 1]} ${a.d}–${b.d}`;
  if (a.y === b.y) return `${PROJ_EXPORT_MONTHS[a.m - 1]} ${a.d}–${PROJ_EXPORT_MONTHS[b.m - 1]} ${b.d}`;
  return `${PROJ_EXPORT_MONTHS[a.m - 1]} ${a.d}, ${a.y}–${PROJ_EXPORT_MONTHS[b.m - 1]} ${b.d}, ${b.y}`;
}
function projExportMonday(ymd) {
  const c = projExportParts(ymd); if (!c) return ymd;
  const dow = new Date(Date.UTC(c.y, c.m - 1, c.d)).getUTCDay();
  return projAddDays(ymd, -((dow + 6) % 7));
}
/* Which stretch of days an export covers. Period mode with a configured
   period containing today uses that period; week mode uses the anchor week
   containing today; otherwise the current calendar week, Monday–Sunday.
   "previous"/"next" step one stretch in the same mode; a configured period
   may also be picked by id. Returns { id, label, start, end }. */
export function projExportRange(settings, today, choice) {
  const t = projCivil(today) ? today : projCivil(new Date().toISOString().slice(0, 10)) ? new Date().toISOString().slice(0, 10) : today;
  const mode = choice && typeof choice === "object" ? String(choice.type || "current") : String(choice || "current");
  const periods = (Array.isArray(settings && settings.periods) ? settings.periods : [])
    .filter((p) => p && p.id && projCivil(p.start) && projCivil(p.end))
    .slice().sort((a, b) => String(a.start).localeCompare(String(b.start)) || String(a.id).localeCompare(String(b.id)));
  if (settings && settings.periodMode === "period" && periods.length) {
    if (mode === "period") {
      const picked = periods.find((p) => p.id === String((choice && choice.id) || ""));
      if (picked) return { id: picked.id, label: `${picked.id} · ${projExportRangeDates(picked.start, picked.end)}`, start: picked.start, end: picked.end };
    }
    const containing = periods.find((p) => p.start <= t && t <= p.end);
    if (containing && (mode === "current" || mode === "period")) {
      return { id: containing.id, label: `${containing.id} · ${projExportRangeDates(containing.start, containing.end)}`, start: containing.start, end: containing.end };
    }
    if (mode === "previous" || mode === "next") {
      const near = mode === "previous"
        ? periods.filter((p) => p.end < t).pop()
        : periods.find((p) => p.start > t);
      if (near) return { id: near.id, label: `${near.id} · ${projExportRangeDates(near.start, near.end)}`, start: near.start, end: near.end };
      if (containing) return { id: containing.id, label: `${containing.id} · ${projExportRangeDates(containing.start, containing.end)}`, start: containing.start, end: containing.end };
    }
    if (containing) return { id: containing.id, label: `${containing.id} · ${projExportRangeDates(containing.start, containing.end)}`, start: containing.start, end: containing.end };
    /* Periods are configured but none contains today: fall through to the
       calendar week rather than exporting nothing by construction. */
  }
  if (settings && settings.periodMode === "week") {
    const anchor = projCivil(settings.weekAnchor) ? settings.weekAnchor : "2026-01-18";
    const n = Math.floor(projDaysBetween(anchor, t) / 7);
    const shift = mode === "previous" ? -1 : mode === "next" ? 1 : 0;
    const start = projAddDays(anchor, (n + shift) * 7), end = projAddDays(start, 6);
    return { id: `Week ${n + shift + 1}`, label: `Week ${n + shift + 1} · ${projExportRangeDates(start, end)}`, start, end };
  }
  const shift = mode === "previous" ? -7 : mode === "next" ? 7 : 0;
  const start = projAddDays(projExportMonday(t), shift), end = projAddDays(start, 6);
  return { id: "calendar-week", label: `Week of ${projExportDateShort(start)}`, start, end };
}
export function projExportChoices(settings, today) {
  const cur = projExportRange(settings, today, "current");
  const prev = projExportRange(settings, today, "previous");
  const next = projExportRange(settings, today, "next");
  const out = [
    { key: "current", label: `Current — ${cur.label}` },
    { key: "previous", label: `Previous — ${prev.label}` },
    { key: "next", label: `Next — ${next.label}` },
  ];
  if (settings && settings.periodMode === "period") {
    (Array.isArray(settings.periods) ? settings.periods : []).forEach((p) => {
      if (p && p.id) out.push({ key: "period:" + p.id, label: `${p.id} (${projExportRangeDates(p.start, p.end)})` });
    });
  }
  return out;
}
function projExportValue(item, field, settings) {
  if (field === "name") return String(item.name || "").replace(/\s+/g, " ").trim();
  if (field === "postDate") return projExportDateShort(item.postDate);
  if (field === "assignees") {
    const names = (item.assignees || []).map((a) => a.name || a.username).filter(Boolean);
    const joined = names.join(", ");
    if (item.othersCount) return joined ? `${joined} +${item.othersCount} others` : `+${item.othersCount} others`;
    return joined || "Unassigned";
  }
  if (field === "status") return projStatusLabel(item.status, settings);
  if (field === "format") { const f = (settings.formats || []).find((x) => x.id === item.formatId); return f ? f.label : (item.formatId || ""); }
  if (field === "category") { const c = (settings.categories || []).find((x) => x.id === item.categoryId); return c ? c.label : (item.categoryId || ""); }
  if (field === "period") { const p = item.period || projPeriodFor(item.postDate, settings); return p ? p.label : "n/a"; }
  return "";
}
function projExportEscapeHtml(value) {
  return String(value == null ? "" : value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
function projExportSelection(items, settings, options, today) {
  const opts = isObj(options) ? options : {};
  const cfg = projExportConfig(opts, settings);
  let rangeChoice = opts.range;
  if (typeof rangeChoice === "string" && rangeChoice.startsWith("period:")) {
    rangeChoice = { type: "period", id: rangeChoice.slice("period:".length) };
  }
  const range = projExportRange(settings, today, rangeChoice || "current");
  const picked = (Array.isArray(items) ? items : [])
    .filter((it) => it && it.postDate && it.postDate >= range.start && it.postDate <= range.end
      && PROJ_EXPORT_ACTIVE_STATUSES.includes(it.status))
    .slice().sort((a, b) => String(a.postDate).localeCompare(String(b.postDate))
      || String(a.name).localeCompare(String(b.name)) || String(a.id).localeCompare(String(b.id)));
  return { cfg, range, picked };
}
function projExportEntries(item, settings, cfg) {
  return cfg.fields
    .map((field) => ({ field, value: projExportValue(item, field, settings) }))
    .filter((entry, i) => entry.value !== "" || (cfg.fields[i] !== "format" && cfg.fields[i] !== "category"));
}
function projExportHtmlFor(selection, settings) {
  const { cfg, range, picked } = selection;
  if (!picked.length) return `No deliverables in progress for ${projExportEscapeHtml(range.label)}.`;
  const lines = picked.map((it) => "- " + projExportEntries(it, settings, cfg)
    .map((entry) => entry.field === "name" && entry.value
      ? `<strong>${projExportEscapeHtml(entry.value)}</strong>`
      : projExportEscapeHtml(entry.value))
    .join(projExportEscapeHtml(cfg.separator)));
  return (cfg.heading ? [`<strong><u>${projExportEscapeHtml(range.label)}</u></strong>`].concat(lines) : lines).join("<br>\n");
}
/* The HTML flavour of the same agenda export: the heading (when on) is bold
   and underlined, each project Name is bold, and every other field stays
   plain. All values are escaped before they are placed in markup. */
export function projBuildExportHtml(items, settings, options, today) {
  return projExportHtmlFor(projExportSelection(items, settings, options, today), settings);
}
/* Compose the agenda text: one item per line, "- " then the fields joined by
   the separator; an optional heading line naming the stretch; an empty
   stretch is one plain line saying so, never an empty string. The return
   also carries the parallel HTML flavour for rich-text paste targets. */
export function projBuildExport(items, settings, options, today) {
  const selection = projExportSelection(items, settings, options, today);
  const { cfg, range, picked } = selection;
  const lines = picked.map((it) => "- " + projExportEntries(it, settings, cfg)
    .map((entry) => entry.value)
    .join(cfg.separator));
  const text = !picked.length
    ? `No deliverables in progress for ${range.label}.`
    : (cfg.heading ? [range.label].concat(lines) : lines).join("\n");
  return { text, html: projExportHtmlFor(selection, settings), count: picked.length, range, fields: cfg.fields, separator: cfg.separator, heading: cfg.heading, choices: projExportChoices(settings, today) };
}

/* ---- the one Format registry. Requests, proposals, import and email all resolve through this. ---- */
export const PROJ_DEFAULT_FORMATS = [
  { id: "insta-post",  label: "Instagram Post",   tone: "purple" },
  { id: "insta-story", label: "Instagram Story",  tone: "pink" },
  { id: "flyer",       label: "Flyer",            tone: "blue" },
  { id: "newsletter",  label: "Newsletter",       tone: "teal" },
  { id: "tiktok-reel", label: "TikTok / Reel",    tone: "grey" },
  { id: "email",       label: "Email",            tone: "gold" },
  { id: "blog",        label: "Blog Post",        tone: "green" },
  { id: "other",       label: "Other",            tone: "grey", other: true },
  { id: "unsure",      label: "Unsure",           tone: "grey", other: true },
];
export const PROJ_DEFAULT_CATEGORIES = [
  { id: "recap", label: "Recap", tone: "blue" }, { id: "info", label: "Info", tone: "teal" },
  { id: "pre-event", label: "Pre-Event", tone: "gold" }, { id: "marketing", label: "Marketing", tone: "purple" },
];
export const PROJ_TONES = ["grey", "gold", "blue", "purple", "orange", "teal", "green", "red", "pink"];
export const PROJ_DEFAULT_DIRECTORATES = ["Engagement", "Programs", "Wellness & Support", "Operations", "Executive", "Badger SPILL"];

/* A source Content Type or Type word resolved to a candidate format id, or null when it needs a
   person's decision. TikTok and Reel spellings combine into the one combined format. */
const FORMAT_WORDS = [
  [/instagram post|insta post|ig post|feed post/, "insta-post"],
  [/instagram story|insta story|ig story|story/, "insta-story"],
  [/instagram|insta\b|ig\b/, "insta-post"],
  [/tiktok|reel/, "tiktok-reel"],
  [/flyer|poster|print/, "flyer"],
  [/newsletter/, "newsletter"],
  [/email/, "email"],
  [/blog/, "blog"],
];
export function projFormatFromWord(word, formats) {
  const w = String(word == null ? "" : word).trim().toLowerCase();
  if (!w) return null;
  const list = formats && formats.length ? formats : PROJ_DEFAULT_FORMATS;
  for (const f of list) if (f.label.toLowerCase() === w || f.id === w) return f.id;
  for (const [re, id] of FORMAT_WORDS) if (re.test(w) && list.some((f) => f.id === id)) return id;
  return null;
}

/* ---- board settings: one view both halves answer, one check both halves refuse by. ---- */
export function projDefaultSettings() {
  return {
    enabled: false,                 /* the Engagement board switch; the master feature switch is separate */
    mailOn: false,                  /* real project mail: separate, and off */
    leadOn: false,                  /* lead coordination: off; hiding controls never rewrites lead data */
    timezone: PROJ_TZ,
    periodMode: "period",           /* "period" (pay-period table) or "week" (Week # from an anchor) */
    weekAnchor: "2026-01-18",
    periods: [],                    /* [{id, start, end}] civil dates; outside them the label says so */
    managersMode: "default",        /* "default": the Engagement directors group + extras; "explicit": ids only */
    managerExtras: [],
    managerIds: [],
    assignablePeople: [],           /* usernames Board Settings adds as assignable, beyond the default directorates */
    assignableGroups: [],           /* directorate (profile area) ids Board Settings adds as assignable */
    requiredFields: ["postDate"],   /* name is always required; legacy "type" normalises to "format" */
    assigneeDefaultCols: PROJ_ASSIGNEE_DEFAULT_COLS.slice(),
    managerDefaultCols: PROJ_MANAGER_DEFAULT_COLS.slice(),
    columnStyles: {},               /* columnId -> palette id (shared board style) */
    roleStyles: {},                 /* role kind id -> palette id: people holding that role are highlighted on the board (fixes2) */
    formats: PROJ_DEFAULT_FORMATS.map((f) => ({ ...f })),
    categories: PROJ_DEFAULT_CATEGORIES.map((c) => ({ ...c })),
    statusTones: {},                /* statusId -> tone override */
    statusLabels: {},               /* statusId -> label override (the waiting stage reads Unassigned) */
    directorates: PROJ_DEFAULT_DIRECTORATES.slice(),
    requesterReview: { overrideWho: "managers" },  /* "managers" | "admins" | "off" */
    metricsVisibility: "managers-own",             /* "managers" | "managers-own" | "team" */
    reminders: { assignment: true, beforeDays: 3, onDay: true, overdueWeekly: true, sendHour: 9, summaryWeekday: 1 },
    hoverDelayMs: 400,
    links: { maxPerRequest: 5 },   /* request references are links only (owner's decision, 12 November 2026) */
    export: { fields: ["name", "postDate", "assignees", "status"], separator: " - ", heading: true },  /* the agenda export's saved shape */
    version: 0, updatedAt: null, updatedBy: "",
  };
}
const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const strList = (v, max) => (Array.isArray(v) ? v.filter((x) => typeof x === "string" && x).slice(0, max || 200) : []);
const colList = (v, fallback) => {
  const out = strList(v, PROJ_COLUMN_IDS.length).filter((c) => PROJ_COLUMN_IDS.includes(c));
  for (const locked of ["name", "next"]) if (!out.includes(locked)) out.push(locked);
  return out.length ? PROJ_COLUMN_ORDER.filter((c) => out.includes(c)) : fallback.slice();
};
function optionList(v, fallback) {
  if (!Array.isArray(v)) return fallback.map((f) => ({ ...f }));
  const out = [];
  for (const o of v.slice(0, 60)) {
    if (!isObj(o) || typeof o.id !== "string" || !o.id || typeof o.label !== "string" || !o.label) continue;
    out.push({ id: o.id.slice(0, 40), label: o.label.slice(0, 60), tone: PROJ_TONES.includes(o.tone) ? o.tone : "grey",
               off: o.off === true, other: o.other === true });
  }
  return out.length ? out : fallback.map((f) => ({ ...f }));
}
export function projSettingsView(raw) {
  const d = projDefaultSettings();
  if (!isObj(raw)) return d;
  const s = { ...d };
  s.enabled = raw.enabled === true;
  s.mailOn = raw.mailOn === true;
  s.leadOn = raw.leadOn === true;
  if (typeof raw.timezone === "string" && raw.timezone) s.timezone = raw.timezone.slice(0, 60);
  if (raw.periodMode === "week" || raw.periodMode === "period") s.periodMode = raw.periodMode;
  if (typeof raw.weekAnchor === "string" && projCivil(raw.weekAnchor)) s.weekAnchor = raw.weekAnchor;
  if (Array.isArray(raw.periods)) s.periods = raw.periods.slice(0, 80).filter((p) => isObj(p) && typeof p.id === "string" && projCivil(p.start) && projCivil(p.end))
    .map((p) => ({ id: p.id.slice(0, 20), start: p.start, end: p.end }));
  if (raw.managersMode === "explicit" || raw.managersMode === "default") s.managersMode = raw.managersMode;
  s.managerExtras = strList(raw.managerExtras, 100);
  s.managerIds = strList(raw.managerIds, 100);
  s.assignablePeople = strList(raw.assignablePeople, 100);
  s.assignableGroups = strList(raw.assignableGroups, 40);
  if (Array.isArray(raw.requiredFields)) {
    s.requiredFields = raw.requiredFields.filter((f) => ["postDate", "assignees", "format", "category", "description", "example"].includes(f)
      || f === "type" || f === "contentType");
    /* A legacy required "type"/"contentType" normalises to the one Format requirement; an invisible
       mandatory field must never survive the consolidation. */
    if (s.requiredFields.some((f) => f === "type" || f === "contentType")) {
      s.requiredFields = s.requiredFields.filter((f) => f !== "type" && f !== "contentType");
      if (!s.requiredFields.includes("format")) s.requiredFields.push("format");
    }
  }
  s.assigneeDefaultCols = colList(raw.assigneeDefaultCols, PROJ_ASSIGNEE_DEFAULT_COLS);
  s.managerDefaultCols = colList(raw.managerDefaultCols, PROJ_MANAGER_DEFAULT_COLS);
  if (s.assigneeDefaultCols.includes("assignees")) s.assigneeDefaultCols = s.assigneeDefaultCols.filter((c) => c !== "assignees");
  if (isObj(raw.columnStyles)) {
    s.columnStyles = {};
    for (const [k, v] of Object.entries(raw.columnStyles)) if (PROJ_COLUMN_IDS.includes(k) && PROJ_PALETTE_IDS.includes(v)) s.columnStyles[k] = v;
  }
  if (isObj(raw.roleStyles)) {
    s.roleStyles = {};
    for (const [k, v] of Object.entries(raw.roleStyles)) if (PROJ_ROLE_HIGHLIGHT_IDS.includes(k) && PROJ_PALETTE_IDS.includes(v)) s.roleStyles[k] = v;
  }
  s.formats = optionList(raw.formats, PROJ_DEFAULT_FORMATS);
  s.categories = optionList(raw.categories, PROJ_DEFAULT_CATEGORIES);
  if (isObj(raw.statusTones)) { s.statusTones = {}; for (const [k, v] of Object.entries(raw.statusTones)) if (PROJ_STATUS_IDS.includes(k) && PROJ_TONES.includes(v)) s.statusTones[k] = v; }
  if (isObj(raw.statusLabels)) { s.statusLabels = {}; for (const [k, v] of Object.entries(raw.statusLabels)) if (PROJ_STATUS_IDS.includes(k) && typeof v === "string" && v) s.statusLabels[k] = v.slice(0, 40); }
  if (Array.isArray(raw.directorates) && raw.directorates.length) s.directorates = strList(raw.directorates, 40);
  if (isObj(raw.requesterReview) && ["managers", "admins", "off"].includes(raw.requesterReview.overrideWho)) s.requesterReview = { overrideWho: raw.requesterReview.overrideWho };
  if (["managers", "managers-own", "team"].includes(raw.metricsVisibility)) s.metricsVisibility = raw.metricsVisibility;
  if (isObj(raw.reminders)) {
    const r = raw.reminders;
    s.reminders = {
      assignment: r.assignment !== false,
      beforeDays: Number.isInteger(r.beforeDays) && r.beforeDays >= 0 && r.beforeDays <= 30 ? r.beforeDays : 3,
      onDay: r.onDay !== false,
      overdueWeekly: r.overdueWeekly !== false,
      sendHour: Number.isInteger(r.sendHour) && r.sendHour >= 0 && r.sendHour <= 23 ? r.sendHour : 9,
      summaryWeekday: Number.isInteger(r.summaryWeekday) && r.summaryWeekday >= 0 && r.summaryWeekday <= 6 ? r.summaryWeekday : 1,
    };
  }
  if ([0, 200, 400, 600].includes(raw.hoverDelayMs)) s.hoverDelayMs = raw.hoverDelayMs;
  if (isObj(raw.links)) {
    const a = raw.links;
    s.links = { maxPerRequest: Number.isInteger(a.maxPerRequest) && a.maxPerRequest > 0 && a.maxPerRequest <= 20 ? a.maxPerRequest : 5 };
  }
  if (isObj(raw.export)) {
    s.export = {
      fields: projExportFieldList(raw.export.fields, d.export.fields),
      separator: PROJ_EXPORT_SEPARATORS.includes(raw.export.separator) ? raw.export.separator : d.export.separator,
      heading: raw.export.heading !== false,
    };
  }
  s.version = Number.isInteger(raw.version) && raw.version > 0 ? raw.version : 0;
  s.updatedAt = raw.updatedAt || null;
  s.updatedBy = typeof raw.updatedBy === "string" ? raw.updatedBy : "";
  return s;
}

/* ---- who may be assigned (owner, 16 November 2026). The default is the
   Directorate of Engagement plus Executive — the roster's own area field is the
   directorate — and Board Settings may add people (assignablePeople) and whole
   directorates (assignableGroups, area ids) beyond it. Resolved from current
   records on every call, like the managers list. People are the people-table
   shape: { username, profile: { area } }. */
export const PROJ_ASSIGNABLE_DEFAULT_AREAS = ["engagement", "executive"];
export function projAssignableUsernames(settings, people) {
  const areas = new Set([...PROJ_ASSIGNABLE_DEFAULT_AREAS, ...((settings && settings.assignableGroups) || [])]);
  const extra = new Set((settings && settings.assignablePeople) || []);
  const out = new Set();
  for (const p of people || []) {
    if (!p || !p.username) continue;
    if (extra.has(p.username) || areas.has(String((p.profile || {}).area || ""))) out.add(p.username);
  }
  return out;
}

/* ---- civil dates. Post Dates are civil dates in the board timezone, never instants. ---- */
export function projCivil(v) {
  if (typeof v !== "string") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.trim());
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return m[0] === v.trim() ? v.trim() : `${m[1]}-${m[2]}-${m[3]}`;
}
export function projAddDays(ymd, n) {
  const [y, mo, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, mo - 1, d) + n * 86400000);
  return dt.toISOString().slice(0, 10);
}
export function projDaysBetween(a, b) { /* whole days from a to b (b - a), civil */
  const [y1, m1, d1] = a.split("-").map(Number);
  const [y2, m2, d2] = b.split("-").map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}
/* Period/Week # from Post Date. A missing date has no period. A date that falls outside every
   configured period reads "n/a" (owner, 12 Nov 2026 — it read "Outside schedule" before): the
   board's periods list is empty by default and only holds the periods a manager configures, so
   any dated item whose Post Date is in no configured period gets this label; imported rows keep
   their dates, so imported work shows it whenever its date is outside the configured periods. */
export function projPeriodFor(postDate, settings) {
  if (!postDate) return null;
  if (settings.periodMode === "week") {
    const diff = projDaysBetween(settings.weekAnchor, postDate);
    if (diff < 0) return { id: "", label: "Before Week 1" };
    const n = Math.floor(diff / 7) + 1;
    return { id: "week-" + n, label: "Week " + n };
  }
  for (const p of settings.periods) if (postDate >= p.start && postDate <= p.end) return { id: p.id, label: p.id };
  return { id: "", label: "n/a" };
}

/* ---- links ---- */
export function projValidUrl(v) {
  if (typeof v !== "string") return false;
  const s = v.trim();
  if (!s || s.length > PROJ_LIMITS.url) return false;
  try { const u = new URL(s); return u.protocol === "http:" || u.protocol === "https:"; } catch { return false; }
}
/* A saved link's short friendly label: known services by exact host/path, never a lookalike. */
export function projFriendlyLabel(url) {
  let u; try { u = new URL(String(url || "")); } catch { return ""; }
  const host = u.hostname.toLowerCase();
  if (host === "www.canva.com" || host === "canva.com") return "Canva";
  if (host === "docs.google.com") {
    if (u.pathname.includes("/spreadsheets/")) return "Sheets";
    if (u.pathname.includes("/document/")) return "Docs";
    if (u.pathname.includes("/presentation/")) return "Slides";
    return "Docs";
  }
  if (host === "drive.google.com") return "Drive";
  if (host === "forms.gle" || host === "docs.google.com") return "Forms";
  const first = host.replace(/^www\./, "").split(".")[0];
  return first ? first.charAt(0).toUpperCase() + first.slice(1) : host;
}

/* ---- the next action, derived from the record and who is looking. A control, not data. ---- */
export function projNextAction(item, viewer, settings) {
  /* viewer: {manager, assignee, requester, requesterPending} */
  const st = item.status;
  if (st === "posted") return { kind: "text", label: "Posted" };
  if (st === "cancelled") return { kind: "text", label: "Cancelled" };
  const hasLink = projValidUrl(item.outputUrl);
  if (st === "review") {
    if (viewer.manager) return { kind: "action", action: "review", label: "Review" };
    return { kind: "text", label: "With manager" };
  }
  if (st === "approved") {
    if (viewer.requesterPending) {
      if (viewer.requester) return { kind: "action", action: "requester-review", label: "Review" };
      if (viewer.manager) return { kind: "text", label: "Waiting for requester" };
      return { kind: "text", label: "With manager" };
    }
    if (viewer.manager) return { kind: "action", action: "post", label: "Mark Posted" };
    return { kind: "text", label: "With manager" };
  }
  if (!item.assignees || !item.assignees.length) {
    if (viewer.manager) return { kind: "action", action: "assign", label: "Assign people" };
    return { kind: "text", label: "Unassigned" };
  }
  if (!hasLink) {
    if (viewer.manager || viewer.assignee) return { kind: "action", action: "add-link", label: "Add link" };
    return { kind: "text", label: "No link yet" };
  }
  if (viewer.manager || viewer.assignee) return { kind: "action", action: "submit", label: "Submit for review" };
  return { kind: "text", label: "In progress" };
}

/* Required-field validation over a candidate item. Name always; the rest from settings. Used by
   create, inline edit of a required field, finalize/assign and bulk paths alike. */
export function projMissingRequired(item, settings) {
  const missing = [];
  if (!String(item.name || "").trim()) missing.push("name");
  for (const f of settings.requiredFields) {
    if (f === "postDate" && !projCivil(item.postDate || "")) missing.push("postDate");
    if (f === "assignees" && !(item.assignees && item.assignees.length)) missing.push("assignees");
    if (f === "format" && !item.formatId) missing.push("format");
    if (f === "category" && !item.categoryId) missing.push("category");
    if (f === "description" && !String(item.description || "").trim()) missing.push("description");
    if (f === "example" && !projValidUrl(item.exampleUrl || "")) missing.push("example");
  }
  return missing;
}

/* Whether a status move is allowed at all, before field guards. Posted/Cancelled are reached and
   left only through their own actions so attribution and the requester gate cannot be bypassed. */
export function projTransitionOk(from, to) {
  if (from === to) return true;
  if (!PROJ_STATUS_IDS.includes(to)) return false;
  if (to === "posted" || to === "approved") return false;      /* approve/post actions own these */
  if (from === "posted") return false;                          /* reopen owns leaving Posted */
  if (to === "review") return false;                            /* submit owns entering Review */
  return true;
}
