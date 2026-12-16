/* org.mjs — THE ORG CHART AND THE ORGANIZATIONAL DESIGN, as data. Addendum 5b, approved by Nicholas on 5 October 2026
 * (ORG-1 to ORG-8 in QUEUE.md).
 *
 * WHAT IS STORED, AND WHAT IS NOT. People are never stored here: occupants, names, titles, photos, directorates and
 * levels are READ from the roster every time a view opens (netlify/actions/org.mjs), so there is no second, copied
 * roster and turnover needs nobody to touch this. What is stored (kv `org_config`, over ORG_DEFAULTS) is structure:
 * the positions that persist when empty, his reporting rules, which position is each directorate's Director, explicit
 * overrides, external entries (UHS, with no intranet account), and the Organizational Design map. Placing somebody on
 * the chart grants nothing, appoints nobody and changes no account.
 *
 * FOUR KINDS OF RECORD, EACH WITH A STABLE ID: people (their roster address), positions ("pos:" + the title's slug),
 * organizational units and functions (the design map's ids), and typed relationships (reporting, dual, advisory,
 * partner). Collaboration on the design map is never a reporting line.
 *
 * EVERYTHING BELOW IS PURE and written in the style the browser can run, because the Mock in repo/assets/js/app.js
 * carries a line-for-line twin of each function (…M) and ops/suite_org.mjs runs both over the same inputs. Change one,
 * change both.
 */

/* ---------- his defaults ----------
   repo/modules/org-design.json, authored: his reporting rules (rules 1 to 3 are the SPECIFIC ones — a person two of them
   claim, for different positions, is flagged for an explicit override and never guessed; directors are never routed
   through the Managing Director), which position is each directorate's Director (empty: the one Director-level
   position there if exactly one, otherwise a flag), the positions that persist when empty, and his slide, rev. 12 March
   2026 ("Crisis Intervention" shown as "Crisis Response Referral": Badger Supports is non-clinical, and the approved
   current wording is not in the records). The function bundle cannot read repo/modules at runtime, so it reads the
   generated copy (netlify/lib/derive-builtin-org.mjs). */
import { ORG_SHIPPED } from "./builtin-org.mjs";
export const ORG_DEFAULTS = (function () { var d = JSON.parse(JSON.stringify(ORG_SHIPPED)); delete d._comment; return d; })();

/* ---------- AM11-10 · THE DESIGN AS BOXES A MAINTAINER CAN EDIT ----------
   His amendment 11 (5 Oct 2026): add, delete, rename, move, reorder, group and connect boxes. The design keeps its shape —
   a top row (the Executive Director, the advisors beside it, the boxes to its right), directorates, and the units inside
   a directorate — and a unit may now hold units of its own (that is what grouping makes), at most three levels under its
   directorate. A connection is a labelled line from one box to another, drawn as dual reporting. Nothing here is a
   person, an account, a position or a permission: a box may NAME an existing position (`position: "pos:…"`), and removing
   the box removes only the box. Twins: orgDesignCleanM and orgDesignCheckM in repo/assets/js/app.js. */
function orgDText(v, n) {
  return String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n);
}
function orgDId(v) {
  var s = String(v == null ? "" : v);
  return /^[a-z][a-z0-9-]{0,79}$/.test(s) ? s : "";
}
/* ORGD-SPILL-STYLE, 11 October 2026 — a directorate's `style` may be "spill", the blue Badger SPILL wears on People
   and on the org chart. The Colour list in app.js (orgdStyles) offers exactly STYLES, in this order, and the Mock's
   twin keeps the same list; ops/suite_org.mjs holds the three equal. */
/** Every box with an id of its own and a name, every list bounded, every connection between two boxes that exist. */
export function orgDesignClean(raw, fallback) {
  var d = raw && typeof raw === "object" ? raw : {}, f = fallback || {}, seen = {}, DEPTH = 3, STYLES = ["ws", "craft", "biz", "eng", "exec", "spill", "other"];
  var take = function (id) { if (!id || seen[id]) return ""; seen[id] = 1; return id; };
  var pos = function (o, b) { if (/^pos:[a-z0-9-]{1,100}$/.test(String(b.position || ""))) o.position = String(b.position); return o; };
  var tbox = function (b) {
    if (!b || typeof b !== "object") return null;
    var id = take(orgDId(b.id)), name = orgDText(b.name, 80);
    return id && name ? pos({ id: id, name: name }, b) : null;
  };
  var unit = function (b, depth) {
    if (!b || typeof b !== "object") return null;
    var id = take(orgDId(b.id)), name = orgDText(b.name, 80);
    if (!id || !name) return null;
    var o = pos({ id: id, name: name, functions: (Array.isArray(b.functions) ? b.functions : []).map(function (x) { return orgDText(x, 80); }).filter(Boolean).slice(0, 12) }, b);
    if (depth < DEPTH && Array.isArray(b.units)) {
      var kids = b.units.map(function (k) { return unit(k, depth + 1); }).filter(Boolean).slice(0, 30);
      if (kids.length) o.units = kids;
    }
    return o;
  };
  var top0 = d.top && typeof d.top === "object" ? d.top : (f.top || {});
  var exec = tbox(top0.exec) || tbox((f.top || {}).exec) || null;
  var top = { exec: exec,
              advisors: (Array.isArray(top0.advisors) ? top0.advisors : []).map(tbox).filter(Boolean).slice(0, 12),
              right: (Array.isArray(top0.right) ? top0.right : []).map(tbox).filter(Boolean).slice(0, 12) };
  var dirs = (Array.isArray(d.directorates) ? d.directorates : []).map(function (x) {
    if (!x || typeof x !== "object") return null;
    var id = take(orgDId(x.id)), name = orgDText(x.name, 80);
    if (!id || !name) return null;
    var o = { id: id, name: name, abbr: orgDText(x.abbr, 8) };
    if (STYLES.indexOf(x.style) !== -1) o.style = x.style;
    o.units = (Array.isArray(x.units) ? x.units : []).map(function (u) { return unit(u, 1); }).filter(Boolean).slice(0, 30);
    return o;
  }).filter(Boolean).slice(0, 12);
  var dual = (Array.isArray(d.dual) ? d.dual : []).map(function (c) {
    if (!c || typeof c !== "object") return null;
    var from = orgDId(c.from), to = orgDId(c.to);
    return from && to && from !== to && seen[from] && seen[to] ? { from: from, to: to, label: orgDText(c.label, 120) } : null;
  }).filter(Boolean).slice(0, 40);
  return { top: top, directorates: dirs, dual: dual };
}
/** What a design would break, each named by its box: a box twice, a box with no name, a box nested past three levels,
    and a connection to itself, to a box that is not there, or to a box inside its own branch (a reporting loop). */
export function orgDesignCheck(raw) {
  var d = raw && typeof raw === "object" ? raw : {}, out = [], seen = {}, parent = {}, name = {}, DEPTH = 3;
  var visit = function (b, par, depth) {
    if (!b || typeof b !== "object") return;
    var id = String(b.id || ""), nm = orgDText(b.name, 80);
    if (!nm) out.push({ code: "noname", id: id, name: id });
    if (seen[id]) out.push({ code: "dup", id: id, name: nm || id });
    seen[id] = 1; name[id] = nm || id; parent[id] = par;
    if (depth > DEPTH) out.push({ code: "deep", id: id, name: nm || id });
    (Array.isArray(b.units) ? b.units : []).forEach(function (u) { visit(u, id, depth + 1); });
  };
  var top = d.top && typeof d.top === "object" ? d.top : {}, ex = top.exec && top.exec.id ? String(top.exec.id) : "";
  visit(top.exec, "", 0);
  (Array.isArray(top.advisors) ? top.advisors : []).forEach(function (b) { visit(b, "", 0); });
  (Array.isArray(top.right) ? top.right : []).forEach(function (b) { visit(b, "", 0); });
  (Array.isArray(d.directorates) ? d.directorates : []).forEach(function (x) { visit(x, ex, 0); });
  (Array.isArray(d.dual) ? d.dual : []).forEach(function (c) {
    if (!c || typeof c !== "object") return;
    var f2 = String(c.from || ""), t2 = String(c.to || "");
    if (f2 === t2) { out.push({ code: "self", id: f2, name: name[f2] || f2 }); return; }
    if (!seen[f2] || !seen[t2]) { out.push({ code: "missing", id: f2, name: name[f2] || f2, to: t2 }); return; }
    for (var a = parent[t2], g = 0; a && g < 60; a = parent[a], g++) if (a === f2) { out.push({ code: "cycle", id: f2, name: name[f2] }); return; }
  });
  return out;
}

/* ---------- reading the stored configuration ---------- */
const ORG_KINDS = ["adSpill", "spill", "lpf", "director", "ad", "coordinator", "volunteer", "general"];
function orgClone(v) { return JSON.parse(JSON.stringify(v)); }
/** The stored configuration over the defaults: every part present, every value bounded. `v` is its version. */
export function orgConfigOf(raw) {
  var r = raw && typeof raw === "object" ? raw : {}, D = ORG_DEFAULTS, out = orgClone(D);
  if (Array.isArray(r.rules)) {
    out.rules = r.rules.filter(function (x) { return x && typeof x === "object" && ORG_KINDS.indexOf(x.when) !== -1 && typeof x.to === "string" && x.to; })
      .map(function (x) { return { id: String(x.id || "r-" + x.when).slice(0, 40), when: x.when, to: String(x.to).slice(0, 80), specific: x.specific === true }; });
  }
  if (r.heads && typeof r.heads === "object") Object.keys(r.heads).forEach(function (k) { if (typeof r.heads[k] === "string") out.heads[k] = r.heads[k].slice(0, 120); });
  if (r.positions && typeof r.positions === "object") {
    Object.keys(r.positions).forEach(function (id) {
      var p = r.positions[id];
      if (!/^pos:[a-z0-9-]{1,100}$/.test(id)) return;
      if (p === null) { delete out.positions[id]; return; }
      if (p && typeof p === "object" && typeof p.title === "string" && p.title.trim()) out.positions[id] = { title: p.title.trim().slice(0, 100), area: String(p.area || "").slice(0, 40) };
    });
  }
  if (r.overrides && typeof r.overrides === "object") {
    Object.keys(r.overrides).forEach(function (id) {
      var o = r.overrides[id];
      if (!/^pos:[a-z0-9-]{1,100}$/.test(id) || !o || typeof o !== "object") return;
      out.overrides[id] = { to: String(o.to || "").slice(0, 120), scope: o.scope === "assignment" ? "assignment" : "position", holder: String(o.holder || "").toLowerCase().slice(0, 120),
        dual: (Array.isArray(o.dual) ? o.dual : []).filter(function (x) { return x && typeof x.to === "string"; }).slice(0, 4)
          .map(function (x) { return { to: x.to.slice(0, 120), type: x.type === "shared" ? "shared" : "secondary" }; }) };
    });
  }
  if (Array.isArray(r.external)) {
    out.external = r.external.filter(function (x) { return x && typeof x === "object" && String(x.name || "").trim(); }).slice(0, 60).map(function (x, i) {
      return { id: String(x.id || "x-" + i).slice(0, 40), kind: x.kind === "advisor" ? "advisor" : "uhs", name: String(x.name).trim().slice(0, 100), title: String(x.title || "").slice(0, 100),
               affiliation: String(x.affiliation || "").slice(0, 100), photo: /^https:\/\//.test(String(x.photo || "")) ? String(x.photo).slice(0, 500) : "",
               contact: String(x.contact || "").slice(0, 200) };
    });
  }
  if (r.design && typeof r.design === "object") {
    if (typeof r.design.rev === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.design.rev)) out.design.rev = r.design.rev;
    if (r.design.notes && typeof r.design.notes === "object") out.design.notes = r.design.notes;
    if (r.design.confirmed && typeof r.design.confirmed === "object") out.design.confirmed = r.design.confirmed;
    /* AM11-10 — the boxes are a STRUCTURE now (added, removed, renamed, moved, reordered, grouped, connected), so what is
       stored is cleaned box by box rather than taken as it came: a stored part that is absent keeps the shipped one */
    if ((r.design.top && typeof r.design.top === "object") || Array.isArray(r.design.directorates) || Array.isArray(r.design.dual)) {
      var cl = orgDesignClean({ top: r.design.top && typeof r.design.top === "object" ? r.design.top : out.design.top,
                                directorates: Array.isArray(r.design.directorates) ? r.design.directorates : out.design.directorates,
                                dual: Array.isArray(r.design.dual) ? r.design.dual : out.design.dual }, out.design);
      out.design.top = cl.top; out.design.directorates = cl.directorates; out.design.dual = cl.dual;
    }
  }
  /* AM7-13 — a directorate's directors as a TEAM: `teams[area].principal` names the position shown as its principal
     director, the others drawn beside it as collaboration, never as reporting lines. Chart configuration only. */
  out.teams = orgClone(D.teams || {});
  if (r.teams && typeof r.teams === "object") Object.keys(r.teams).forEach(function (a) {
    var t = r.teams[a];
    if (t === null) { delete out.teams[a]; return; }
    if (t && typeof t === "object" && /^pos:[a-z0-9-]{1,100}$/.test(String(t.principal || ""))) out.teams[a] = { principal: String(t.principal) };
  });
  /* AM7-13 — COORDINATION, Lead Peer Facilitator with Peer Facilitator, many-to-many and never supervision. Links come
     from documented group assignments (worked out on read, never stored) and from a maintainer's hand: `add` pairs set by
     hand, `off` documented pairs a maintainer took away. Pairs are roster addresses, so they live only in the stored
     configuration, never in the shipped file. */
  var rc = r.coord && typeof r.coord === "object" ? r.coord : {}, pair = function (x) {
    return x && typeof x === "object" && /@/.test(String(x.lpf || "")) && /@/.test(String(x.pf || "")) ? { lpf: String(x.lpf).toLowerCase().slice(0, 120), pf: String(x.pf).toLowerCase().slice(0, 120) } : null;
  };
  out.coord = { add: (Array.isArray(rc.add) ? rc.add : []).map(pair).filter(Boolean).slice(0, 400), off: (Array.isArray(rc.off) ? rc.off : []).map(pair).filter(Boolean).slice(0, 400) };
  /* The SPILL Admin grant controls (the owner, 2 December 2026): how many people may hold the
     Managing Director title — 1, or 2 when a super admin sets it — and which one of them is the
     SPILL Admin designee, the only one whose title produces a (pending) SPILL Admin grant. Both
     live only in the stored configuration, never in the shipped file: the defaults are 1 and
     nobody. The limit is enforced where the title is assigned (actions/people.mjs); the
     designation is validated where it is saved (actions/org.mjs › adminOrgSave) and read by the
     SPILL doors (actions/spill.mjs). */
  out.mdLimit = r.mdLimit === 2 ? 2 : 1;
  out.spillAdminDesignee = typeof r.spillAdminDesignee === "string" ? r.spillAdminDesignee.trim().toLowerCase().slice(0, 120) : "";
  out.v = Math.max(0, Math.trunc(Number(r.v) || 0));
  return out;
}

/* ---------- who a person is, for the rules ---------- */
/* ORG-SPILL-AD, 9 Oct 2026: the SPILL head "should be in the Associate Director Position, and not in a duplicate one
   under it". "BADGER SPILL" AND "SPILL" IN A TITLE NAME ONE POSITION: the roster and the SPILL role list say "Associate
   Director of Badger SPILL" where the chart's kept position says "Associate Director of SPILL", and as two slugs the holder
   was drawn as a second box under their own vacancy. Folded here and in orgKindsOf, so a holder, a kept position and a
   rule's `to` all meet; the card still shows the title as the roster spells it. Twins: orgSlugM, orgKindsOfM in app.js. */
export function orgSpillFold(s) { return String(s || "").replace(/\bbadger\s+spill\b/g, "spill"); }
export function orgSlug(title) {
  return "pos:" + orgSpillFold(String(title || "").toLowerCase()).replace(/\([^)]*\)/g, " ").replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 100);
}
/* The title a person holds, without a parenthetical note ("Director of Development (Wellness & Support)" is the
   position "Director of Development"). */
export function orgTitleOf(p) { return String((p && p.title) || "").replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim(); }
/** Every kind of rule a person's roster fields match, most specific first. "advisor" sits outside line management. */
export function orgKindsOf(p) {
  var t = orgSpillFold(orgTitleOf(p).toLowerCase()), raw = String((p && p.title) || "").toLowerCase(), lvl = String((p && p.roleLevel) || "").toLowerCase(),
      mt = String((p && p.memberType) || "").toLowerCase(), area = String((p && p.area) || "").toLowerCase(), out = [];
  if (mt === "advisor" || lvl === "advisor" || /\badvis[eo]r\b/.test(t)) return ["advisor"];
  if (t === "executive director") return ["exec"];
  if (t === "managing director") return ["director"];
  if (t === "associate director of spill") out.push("adSpill");
  else if (area === "spill" || /\bspill\b/.test(t)) out.push("spill");
  if (/\blead peer facilitator\b/.test(t)) out.push("lpf");
  if (/\bassociate\b/.test(t) || lvl === "associate director") out.push("ad");
  else if (/^director\b/.test(t) || lvl === "director") out.push("director");
  if (/\bcoordinator\b/.test(t) || lvl === "coordinator") out.push("coordinator");
  if (/\bgeneral volunteer\b/.test(t)) out.push("general");
  else if (mt === "volunteer" || lvl === "volunteer" || lvl === "peer facilitator" || /\(v\)/.test(raw) || /\bvolunteer\b/.test(t) || /\bpeer facilitator\b/.test(t)) out.push(area ? "volunteer" : "general");
  /* AM7-9 — A SPILL ROLE IS SPILL for somebody whose only place would be "general": the roster's SPILL role (`spill`) is
     the site's own answer to "is this person in Badger SPILL" (inSpill, netlify/lib/store.mjs), and the chart asked a
     narrower question — directorate or title — so a general volunteer holding a SPILL role was drawn under the Managing
     Director. Somebody with a directorate keeps their place there: a SPILL role held beside a director's or a
     coordinator's post is not their line on the chart. */
  var gi = out.indexOf("general");
  if (gi !== -1 && p && p.spill && out.indexOf("spill") === -1) out.splice(gi, 1, "spill");
  return out;
}
/** A Peer Facilitator who is not a lead: the roster's facilitator flag, role level or title. */
export function orgIsPf(p) {
  var t = orgTitleOf(p).toLowerCase(), lvl = String((p && p.roleLevel) || "").toLowerCase();
  if (/\blead peer facilitator\b/.test(t)) return false;
  return !!(p && p.pf) || lvl === "peer facilitator" || /\bpeer facilitator\b/.test(t);
}
/** The group times a person is assigned to, normalised ("Monday 6:00, Tuesday 7:00" → ["monday 6:00", "tuesday 7:00"]). */
export function orgGroupsOf(p) {
  /* "Unassigned", "Pending" and the like are the absence of an assignment, never a shared one */
  return String((p && p.groups) || "").split(/[,;]/).map(function (x) { return x.replace(/\s+/g, " ").trim().toLowerCase(); })
    .filter(function (x) { return x && !/^(unassigned|pending|tbd|tba|none|n\/a|-)$/.test(x); });
}

/* ---------- resolving the chart ---------- */
/** people: [{ email, name, title, roleLevel, memberType, area, photo }] from the roster, or null when the roster could
    not be read. Returns { nodes, advisors, external, flags, personnel }. A node is one person in one position, or one
    vacant position; `parent` is the node it reports to (or ""), `dual` its typed second lines, `flags` what a
    maintainer must decide. */
export function orgResolve(config, people) {
  var C = config, nodes = [], flags = [], byPos = {}, advisors = [];
  var unavailable = !Array.isArray(people);
  (people || []).forEach(function (p) {
    var kinds = orgKindsOf(p), title = orgTitleOf(p) || String(p.roleLevel || ""), pos = orgSlug(title || p.email);
    var n = { id: "a:" + String(p.email).toLowerCase(), email: String(p.email).toLowerCase(), pos: pos, title: title, name: String(p.name || ""), photo: String(p.photo || ""),
              area: String(p.area || ""), shown: String(p.shown || p.area || ""), kinds: kinds, parent: "", rule: "", dual: [], flags: [], vacant: false, pf: orgIsPf(p), groups: orgGroupsOf(p) };
    if (kinds[0] === "advisor") { advisors.push(n); return; }
    nodes.push(n);
    (byPos[pos] = byPos[pos] || []).push(n);
  });
  /* positions that persist: with nobody in them they are a vacancy — unless the roster could not be read at all, in
     which case nothing is called vacant */
  Object.keys(C.positions).forEach(function (id) {
    if (byPos[id] && byPos[id].length) return;
    var p = C.positions[id], v = { id: "v:" + id, email: "", pos: id, title: p.title, name: "", photo: "", area: p.area, shown: String(p.area || ""), kinds: orgKindsOf({ title: p.title, area: p.area }),
                                    parent: "", rule: "", dual: [], flags: [], vacant: !unavailable, unknown: unavailable };
    nodes.push(v); byPos[id] = [v];
  });
  function posByTitle(title) { return orgSlug(title); }
  function headOf(area) {
    if (C.heads[area]) return C.heads[area];
    var dirs = {};
    nodes.forEach(function (n) { if (n.area === area && n.kinds.indexOf("director") !== -1 && n.title.toLowerCase() !== "managing director") dirs[n.pos] = 1; });
    var ids = Object.keys(dirs);
    return ids.length === 1 ? ids[0] : (ids.length ? "?many" : "?none");
  }
  function nodeOf(posId, me) {
    var list = (byPos[posId] || []).filter(function (x) { return x !== me; });
    if (list.length === 1) return { node: list[0] };
    if (!list.length) return { missing: true };
    return { many: list.length };
  }
  nodes.forEach(function (n) {
    if (n.kinds[0] === "exec") return;
    /* an explicit override first, tied to its position — or to its holder, when it was given to one person */
    var ov = C.overrides[n.pos];
    if (ov && ov.scope === "assignment" && ov.holder && ov.holder !== n.email) { n.flags.push("override-lapsed"); ov = null; }
    var target = "", rule = "";
    if (ov && ov.to) { target = ov.to; rule = "override"; }
    else {
      var specific = C.rules.filter(function (r) { return r.specific && n.kinds.indexOf(r.when) !== -1; });
      var targets = {};
      specific.forEach(function (r) { targets[r.to] = r.id; });
      if (Object.keys(targets).length > 1) { n.flags.push("rules-conflict"); n.rule = specific.map(function (r) { return r.id; }).join(","); return; }
      var r = specific[0] || C.rules.filter(function (x) { return !x.specific && n.kinds.indexOf(x.when) !== -1; })[0];
      if (!r) { n.flags.push("no-rule"); return; }
      rule = r.id;
      if (r.to === "head") {
        var h = headOf(n.area);
        if (h === "?many") { n.flags.push("head-unclear"); n.rule = rule; return; }
        if (h === "?none") { n.flags.push("no-head"); n.rule = rule; return; }
        target = h;
      } else target = posByTitle(r.to);
    }
    n.rule = rule;
    if (target === n.pos) { n.flags.push("self"); return; }
    var t = nodeOf(target, n);
    if (t.node) n.parent = t.node.id;
    else if (t.many) n.flags.push("parent-ambiguous");
    else n.flags.push("parent-missing");
    if (ov && ov.dual) ov.dual.forEach(function (d) { var dn = nodeOf(d.to, n); if (dn.node) n.dual.push({ to: dn.node.id, type: d.type }); });
  });
  /* a cycle can only come from overrides; every node on one is flagged, and its parent cleared so the chart still draws */
  var byId = {};
  nodes.forEach(function (n) { byId[n.id] = n; });
  nodes.forEach(function (n) {
    var seen = {}, cur = n, steps = 0;
    while (cur && cur.parent && steps < 500) { if (seen[cur.id]) { n.flags.push("cycle"); break; } seen[cur.id] = 1; cur = byId[cur.parent]; steps++; }
  });
  nodes.forEach(function (n) { if (n.flags.indexOf("cycle") !== -1) n.parent = ""; });
  nodes.forEach(function (n) { n.flags.forEach(function (f) { flags.push({ node: n.id, pos: n.pos, title: n.title, name: n.name, flag: f }); }); });
  /* AM7-13 — the team: the principal director's node with each other director of that directorate, as collaboration */
  var team = [];
  Object.keys(C.teams || {}).forEach(function (area) {
    var pr = C.teams[area].principal, pn = nodes.filter(function (x) { return x.pos === pr && !x.vacant; })[0];
    if (!pn) return;
    nodes.forEach(function (x) {
      if (x !== pn && !x.vacant && x.area === area && x.kinds.indexOf("director") !== -1 && x.title.toLowerCase() !== "managing director") team.push({ a: pn.id, b: x.id, type: "collaboration" });
    });
  });
  /* AM7-13 — coordination: a lead and a facilitator assigned the same group time, plus those set by hand, less those a
     maintainer took away. Never a reporting line. What is unresolved goes to the review list. */
  var leads = nodes.filter(function (x) { return x.kinds.indexOf("lpf") !== -1 && !x.vacant; }), pfs = nodes.filter(function (x) { return x.pf && !x.vacant; });
  var key = function (a, b) { return a + "|" + b; }, off = {}, coord = [], seen = {};
  ((C.coord || {}).off || []).forEach(function (x) { off[key("a:" + x.lpf, "a:" + x.pf)] = 1; });
  leads.forEach(function (l) {
    pfs.forEach(function (f) {
      if (l === f || off[key(l.id, f.id)]) return;
      if (l.groups.some(function (g) { return f.groups.indexOf(g) !== -1; })) { seen[key(l.id, f.id)] = 1; coord.push({ a: l.id, b: f.id, how: "group" }); }
    });
  });
  ((C.coord || {}).add || []).forEach(function (x) {
    var k = key("a:" + x.lpf, "a:" + x.pf);
    if (seen[k] || off[k] || !byId["a:" + x.lpf] || !byId["a:" + x.pf]) return;
    seen[k] = 1; coord.push({ a: "a:" + x.lpf, b: "a:" + x.pf, how: "manual" });
  });
  /* AM10-1, AM10-3 (amendment 10, 5 Oct 2026) — A PEER FACILITATOR SITS BENEATH THE LEADS THEY REPORT TO. The links above
     stay as they are (AM7-13's many-to-many data); amendment 10 draws them as reporting: a facilitator with links reports
     to the first of their leads, and `leads` names every one, so the chart can show the person under each — one person,
     one record. An approved exception for the position still wins; a facilitator whose data names no lead stays where the
     rules put them, on the review list. Placing them settles a placement flag; a lapsed exception stays a decision. */
  var leadsOf = {};
  coord.forEach(function (c) { if (byId[c.a] && byId[c.b]) (leadsOf[c.b] = leadsOf[c.b] || []).push(c.a); });
  pfs.forEach(function (f) {
    var ls = (leadsOf[f.id] || []).filter(function (id) { return id !== f.id && byId[id].parent !== f.id; });
    /* only a facilitator by role: a Director, an associate director, a coordinator or SPILL staff who also facilitates a
       group keeps their own line, and their link stays coordination (found 5 Oct 2026 by the BATCH-35 walk: the demo's
       Directors of Education and Advancement, who facilitate, were drawn under a Lead Peer Facilitator) */
    if (!ls.length || f.rule === "override" || f.kinds.some(function (k) { return ["exec", "adSpill", "spill", "lpf", "director", "ad", "coordinator"].indexOf(k) !== -1; })) return;
    ls.sort(function (a, b) { return (byId[a].name || byId[a].title).localeCompare(byId[b].name || byId[b].title) || a.localeCompare(b); });
    f.parent = ls[0]; f.leads = ls; f.rule = "lead";
    f.flags = f.flags.filter(function (x) { return x === "override-lapsed"; });
    flags = flags.filter(function (x) { return x.node !== f.id || x.flag === "override-lapsed"; });
  });
  var linked = {};
  coord.forEach(function (c) { linked[c.a] = 1; linked[c.b] = 1; });
  var review = { pf: pfs.filter(function (x) { return !linked[x.id]; }).map(function (x) { return x.id; }), lpf: leads.filter(function (x) { return !linked[x.id]; }).map(function (x) { return x.id; }) };
  return { nodes: nodes, advisors: advisors, external: C.external, flags: flags, personnel: unavailable ? "unavailable" : "ok", team: team, coord: coord, review: review };
}

/* AM7-23 — WHAT A SAVE WOULD CHANGE ON THE CHART, for the setup wizard's review: every box whose reporting line moves,
   that appears or goes, or that is placed or left waiting for a decision. Worked out from the chart resolved before and
   after; nothing is stored. Twin: orgMovesM in the Mock in repo/assets/js/app.js. */
export function orgMoves(before, after) {
  var read = function (R) {
    var by = {}, out = {};
    R.nodes.forEach(function (n) { by[n.id] = n; });
    R.nodes.forEach(function (n) { out[n.id] = { title: n.title, name: n.name, to: by[n.parent] ? by[n.parent].title : "", waits: n.flags.length > 0 }; });
    return out;
  };
  var a = read(before), b = read(after), moves = [];
  Object.keys(b).forEach(function (id) {
    var x = a[id], y = b[id];
    if (!x) { moves.push({ id: id, title: y.title, name: y.name, kind: "added", from: "", to: y.to }); return; }
    if (x.waits && !y.waits) moves.push({ id: id, title: y.title, name: y.name, kind: "placed", from: "", to: y.to });
    else if (!x.waits && y.waits) moves.push({ id: id, title: y.title, name: y.name, kind: "waits", from: x.to, to: "" });
    else if (!y.waits && x.to !== y.to) moves.push({ id: id, title: y.title, name: y.name, kind: "moved", from: x.to, to: y.to });
  });
  Object.keys(a).forEach(function (id) { if (!b[id]) moves.push({ id: id, title: a[id].title, name: a[id].name, kind: "removed", from: a[id].to, to: "" }); });
  return moves.sort(function (p, q) { return p.title.localeCompare(q.title) || p.name.localeCompare(q.name); }).slice(0, 300);
}

/** What a maintainer's change may not do: report to itself, make a cycle, name a position that does not exist, or a
    broken link. Returns problems as { code, pos, to } — the action words them. Dual reporting is allowed. */
export function orgValidate(config, people) {
  var problems = [], known = {};
  Object.keys(config.positions).forEach(function (id) { known[id] = 1; });
  (people || []).forEach(function (p) { if (orgKindsOf(p)[0] !== "advisor") known[orgSlug(orgTitleOf(p) || String(p.roleLevel || "") || p.email)] = 1; });
  Object.keys(config.overrides).forEach(function (id) {
    var o = config.overrides[id];
    /* AM7-11 — an exception for a position nobody holds, and that is not kept when empty, is dormant: it is checked when
       somebody holds the position, never allowed to refuse every other save (a shipped exception whose target was absent
       from a roster froze the whole pane — found 5 Oct 2026 by ops/suite_org.mjs on a roster without that Director) */
    if (people && !known[id]) return;
    if (o.to === id) problems.push({ code: "self", pos: id, to: o.to });
    else if (o.to && !known[o.to]) problems.push({ code: "missing", pos: id, to: o.to });
    (o.dual || []).forEach(function (d) { if (d.to === id) problems.push({ code: "self", pos: id, to: d.to }); else if (!known[d.to]) problems.push({ code: "missing", pos: id, to: d.to }); });
  });
  Object.keys(config.heads).forEach(function (a) { var h = config.heads[a]; if (h && !known[h]) problems.push({ code: "missing", pos: "head:" + a, to: h }); });
  if (people) {
    var res = orgResolve(config, people);
    res.flags.forEach(function (f) { if (f.flag === "cycle") problems.push({ code: "cycle", pos: f.pos, to: "" }); });
  }
  var seen = {};
  return problems.filter(function (p) { var k = p.code + p.pos + p.to; if (seen[k]) return false; seen[k] = 1; return true; });
}
