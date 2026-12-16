#!/usr/bin/env python3
"""
SOY4-BUILD.py — SOY-4: the three importers that do not exist. NEW actions only.

Run from the package root:   python3 SOY4-BUILD.py [--check] [--revert]

RULED 26 AUGUST: "if the port isn't successful everything still works." So none of the three
touches an existing action. Each parses its sheet, computes what it WOULD do, and — only on
apply — hands the finished shape to the save action that already exists, by calling that
action's own `run`. Nothing is reimplemented and nothing is edited:

  adminImportTrainingPlan  admin  -> adminSaveTrainingPlan  (already merges per id)
  adminImportContacts      admin  -> adminSaveContacts      (replaces from { contacts: [...] })
  adminImportLinks         SUPER  -> adminSaveLinks, then adminSetLinkHidden ONCE

BOTH HALVES, because CLAUDE.md rule 2 is not negotiable: the same three land in the Mock inside
repo/assets/js/app.js, same shapes, same tiers, same sentences.

THE ONE THAT COULD HAVE DESTROYED SOMETHING, and why it does not.
adminSetLinkHidden (content.mjs, tier super) takes an ABSOLUTE MAP of the whole registry:

    reg.entries.forEach((e) => { if (want[e.id]) e.hidden = true; else delete e.hidden; });

The loop walks EVERY stored entry, so any id the caller omits is UN-HIDDEN. Calling it once per
un-hide — which is how decision I3 was first written — would un-hide every other hidden link on
the site, and looping the calls would leave whatever the last call said. So adminImportLinks
calls it exactly ONCE, with the complete post-import map for every entry, and only AFTER
adminSaveLinks has stored them: the action's own guards read the STORED registry, and an id it
has never seen is a hard refusal, not an ignored row.

Its two refusals are surfaced by name rather than folded into a generic failure:
  "Unable to Save. Leave at least one link showing."      (the whole board hidden)
  'Unable to Save. No link is called "{id}".'             (an id that is not in the registry)

AND ONE CONSTRAINT THE SHEET HAS TO RESPECT. adminSaveLinks refuses a row with no id — it mints
nothing — while the help sheet tells a director that an empty id is what makes a row new. So
adminImportLinks mints a slug from the label for a blank id BEFORE calling it. That is new code
in a new action; adminSaveLinks is untouched.

Every edit asserts its anchor matches EXACTLY ONCE before anything is written. If any anchor has
moved, NOTHING is written and the script names the anchor that failed.
"""
import sys, os

ROOT = os.path.dirname(os.path.abspath(__file__))
APP = os.path.join(ROOT, "repo/assets/js/app.js")
CONTENT = os.path.join(ROOT, "netlify/actions/content.mjs")
TRAINING = os.path.join(ROOT, "netlify/actions/training.mjs")
YS = os.path.join(ROOT, "netlify/lib/yearsetup.mjs")
CHECK, REVERT = "--check" in sys.argv, "--revert" in sys.argv

edits = []
def edit(path, label, old, new): edits.append((path, label, old, new))

# ============================================================ 1 . the server: training
TRAIN_ANCHOR = "  adminDeleteRequirement: {\n"
TRAIN_NEW = r'''  /* ===== SOY-4, 26 August 2026 - THE TRAINING SHEET =========================================
     NEW, and it changes nothing. It reads the sheet, works out what it would do, and on apply
     hands a plan patch to adminSaveTrainingPlan's own run() - the action that already merges
     per id, so this is a mapper and not a second store. With apply:false it writes nothing at
     all, which is the shape every importer on this site already has. */
  adminImportTrainingPlan: {
    tier: "admin",
    async run({ body, session }) {
      let grid;
      try { grid = parseCsv(String(body.csv || "")); }
      catch (e) { return no(String(e.message || e)); }
      if (!grid.length) return no(fmt("srv:general:nothing-to-save", "Nothing to save."));
      const head = grid[0].map((h) => String(h == null ? "" : h).trim().toLowerCase());
      const at = (n) => head.indexOf(n);
      const iId = at("id"), iTitle = at("title"), iReq = at("required"), iDue = at("due"), iNote = at("note");
      if (iId < 0) {
        return no(fmt("srv:soy:training-header",
          "Unable to Read the Training Sheet. Download the spreadsheet again."));
      }
      const current = (await kvGet("training_plan", {})) || {};
      const plan = {}, problems = [];
      let created = 0, updated = 0, unchanged = 0;
      grid.slice(1).forEach((row, n) => {
        if (!row || !row.length || row.every((c) => !String(c == null ? "" : c).trim())) return;
        const id = String(row[iId] == null ? "" : row[iId]).trim();
        if (!id) {
          problems.push({ row: n + 2, message: fmt("srv:soy:training-needs-id",
            "Row {row} needs an id. A training requirement is added on the Training screen, not in this file.",
            { row: n + 2 }) });
          return;
        }
        const cell = (i) => (i < 0 ? null : String(row[i] == null ? "" : row[i]).trim());
        const want = {};
        if (iTitle >= 0) want.title = cell(iTitle);
        if (iReq >= 0) want.off = /^(no|false|0|off)$/i.test(cell(iReq) || "");
        if (iDue >= 0) want.due = cell(iDue);
        if (iNote >= 0) want.note = cell(iNote);
        const cur = current[id];
        if (!cur) { created++; }
        else {
          const same = Object.keys(want).every((k) => {
            if (k === "off") return !!cur.off === !!want.off;
            return String(cur[k] == null ? "" : cur[k]) === String(want[k] == null ? "" : want[k]);
          });
          same ? unchanged++ : updated++;
        }
        plan[id] = want;
      });
      const counted = { created, updated, unchanged, rejected: problems.length, problems };
      if (!body.apply) return ok({ preview: true, applied: false, ...counted });
      if (!Object.keys(plan).length) return no(fmt("srv:general:nothing-to-save", "Nothing to save."));
      const saved = await trainingRoutes.adminSaveTrainingPlan.run({ body: { plan }, session });
      if (!saved.ok) return saved;
      return ok({ preview: true, applied: true, plan: saved.plan, ...counted });
    },
  },

'''
# parseCsv is not in training.mjs's imports. people.mjs already reaches for the same one the
# same way, and content.mjs imports neither of them, so there is no cycle.
edit(TRAINING, "training.mjs - import parseCsv, as people.mjs already does",
     'import { toCsv } from "../lib/csv.mjs";\n',
     'import { toCsv } from "../lib/csv.mjs";\n'
     '/* SOY-4 - the CSV parser adminImportTrainingPlan reads its sheet with. The same one\n'
     '   people.mjs reaches for, from the same place, rather than a third parser. */\n'
     'import { parseCsv } from "./content.mjs";\n')
edit(TRAINING, "training.mjs - adminImportTrainingPlan (new)", TRAIN_ANCHOR, TRAIN_NEW + TRAIN_ANCHOR)

# ============================================================ 2 . the server: contacts and links
CONTENT_ANCHOR = "  adminSetLinkHidden: {\n"
CONTENT_NEW = r'''  /* ===== SOY-4, 26 August 2026 - THE CONTACTS SHEET =========================================
     NEW. Reads the sheet, and on apply hands the finished array to adminSaveContacts' own
     run(), which replaces the list and mints an id for any row that has none. Nothing about
     adminSaveContacts changes. */
  adminImportContacts: {
    tier: "admin",
    async run({ body, session }) {
      let grid;
      try { grid = parseCsv(String(body.csv || "")); }
      catch (e) { return no(String(e.message || e)); }
      if (!grid.length) return no(fmt("srv:general:nothing-to-save", "Nothing to save."));
      const head = grid[0].map((h) => String(h == null ? "" : h).trim().toLowerCase());
      const at = (n) => head.indexOf(n);
      const iId = at("id"), iNeed = at("need");
      if (iId < 0 || iNeed < 0) {
        return no(fmt("srv:soy:contacts-header",
          "Unable to Read the Contacts Sheet. Download the spreadsheet again."));
      }
      const cur = (await kvGet("contacts_list", null)) || { contacts: [] };
      const before = new Map((cur.contacts || []).map((c) => [String(c.id || ""), c]));
      const contacts = [], problems = [];
      let created = 0, updated = 0, unchanged = 0;
      grid.slice(1).forEach((row, n) => {
        if (!row || !row.length || row.every((c) => !String(c == null ? "" : c).trim())) return;
        const cell = (i) => (i < 0 ? "" : String(row[i] == null ? "" : row[i]).trim());
        const need = cell(iNeed);
        if (!need) {
          problems.push({ row: n + 2, message: fmt("srv:soy:contacts-needs-need",
            "Row {row} needs a need. That is the words a member reads on the card.", { row: n + 2 }) });
          return;
        }
        const one = {
          id: cell(iId), need,
          area: cell(at("area")), url: cell(at("url")), urlLabel: cell(at("urllabel")),
          tone: cell(at("tone")), role: cell(at("role")), kind: cell(at("kind")),
          match: cell(at("match")).split(";").map((s) => s.trim()).filter(Boolean),
        };
        contacts.push(one);
        const was = before.get(one.id);
        if (!was) { created++; return; }
        const same = ["need", "area", "url", "urlLabel", "tone", "role", "kind"]
            .every((k) => String(was[k] == null ? "" : was[k]) === String(one[k] == null ? "" : one[k]))
          && (was.match || []).join("|") === one.match.join("|");
        same ? unchanged++ : updated++;
      });
      const removed = (cur.contacts || [])
        .filter((c) => !contacts.some((x) => x.id && x.id === String(c.id || ""))).length;
      const counted = { created, updated, unchanged, rejected: problems.length, problems,
                        preview: { added: new Array(created), changed: new Array(updated),
                                   removed: new Array(removed) } };
      if (!body.apply) return ok({ applied: false, ...counted });
      if (!contacts.length) return no(fmt("srv:general:nothing-to-save", "Nothing to save."));
      const saved = await contentRoutes.adminSaveContacts.run({ body: { contacts }, session });
      if (!saved.ok) return saved;
      return ok({ applied: true, ...counted });
    },
  },

  /* ===== SOY-4, 26 August 2026 - THE LINKS SHEET ==============================================
     NEW, tier SUPER, and the tier is not a choice: applying it calls adminSetLinkHidden, which
     is super, so anything less would be an action that can refuse itself halfway. The Start of
     Year pane is superOnly, so nothing is lost.

     TWO CALLS, IN THIS ORDER, AND THE ORDER IS THE WHOLE SAFETY.
     adminSaveLinks force-preserves `hidden` off the STORED registry and cannot un-hide - that
     is why a `hidden` column needs a second call at all. adminSetLinkHidden can, but it takes
     an ABSOLUTE MAP: its loop walks every stored entry and un-hides every one the map does not
     name. So this sends ONE call carrying the complete post-import hidden set, and sends it
     AFTER the save, because its guards read the STORED registry and refuse an id they have
     never seen. Neither existing action is edited; this is the two-call sequence decision I3
     names, written the only way that is not destructive. */
  adminImportLinks: {
    tier: "super",
    async run({ body, session }) {
      let grid;
      try { grid = parseCsv(String(body.csv || "")); }
      catch (e) { return no(String(e.message || e)); }
      if (!grid.length) return no(fmt("srv:general:nothing-to-save", "Nothing to save."));
      const head = grid[0].map((h) => String(h == null ? "" : h).trim().toLowerCase());
      const at = (n) => head.indexOf(n);
      const iId = at("id"), iLabel = at("label"), iUrl = at("url");
      if (iId < 0 || iLabel < 0 || iUrl < 0) {
        return no(fmt("srv:soy:links-header",
          "Unable to Read the Links Sheet. Download the spreadsheet again."));
      }
      const stored = (await kvGet("linkRegistry", null)) || { entries: [] };
      const before = new Map((stored.entries || []).map((e) => [String(e.id || ""), e]));
      const used = new Set(before.keys());
      /* adminSaveLinks REFUSES a row with no id and mints nothing, while the help sheet tells a
         director an empty id is what makes a row new. So a blank id becomes a slug of the
         label here, in this new action, rather than by changing that one. */
      const slug = (label) => {
        const base = String(label || "").toLowerCase().replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "").slice(0, 40) || "link";
        let id = base, n = 2;
        while (used.has(id)) { id = base + "-" + n; n++; }
        used.add(id);
        return id;
      };
      const entries = [], hidden = {}, problems = [];
      let created = 0, updated = 0, unchanged = 0;
      grid.slice(1).forEach((row, n) => {
        if (!row || !row.length || row.every((c) => !String(c == null ? "" : c).trim())) return;
        const cell = (i) => (i < 0 ? "" : String(row[i] == null ? "" : row[i]).trim());
        const label = cell(iLabel), url = cell(iUrl);
        if (!label || !url) {
          problems.push({ row: n + 2, message: fmt("srv:soy:links-needs-both",
            "Row {row} needs a label and an address.", { row: n + 2 }) });
          return;
        }
        const id = cell(iId) || slug(label);
        const one = { id, label, url,
                      short: cell(at("short")), owner: cell(at("owner")) };
        const lastChecked = before.get(id) && before.get(id).lastChecked;
        if (lastChecked) one.lastChecked = lastChecked;
        entries.push(one);
        /* THE COMPLETE MAP: every entry, hidden or not. An id left out of it is un-hidden by
           the action's own loop, so "not hidden" has to be said, not omitted. */
        if (/^(yes|true|1|hidden)$/i.test(cell(at("hidden")))) hidden[id] = true;
        const was = before.get(id);
        if (!was) { created++; return; }
        const same = ["label", "url", "short", "owner"]
          .every((k) => String(was[k] == null ? "" : was[k]) === String(one[k] == null ? "" : one[k]))
          && !!was.hidden === !!hidden[id];
        same ? unchanged++ : updated++;
      });
      const removed = (stored.entries || [])
        .filter((e) => !entries.some((x) => x.id === String(e.id || ""))).length;
      const counted = { created, updated, unchanged, rejected: problems.length, problems,
                        preview: { added: new Array(created), changed: new Array(updated),
                                   removed: new Array(removed) } };
      if (!body.apply) return ok({ applied: false, ...counted });
      if (!entries.length) return no(fmt("srv:general:nothing-to-save", "Nothing to save."));
      const saved = await contentRoutes.adminSaveLinks.run({
        body: { registry: { ...stored, entries } }, session });
      if (!saved.ok) return saved;
      /* ONE call, the whole map, after the save. Its refusals are the caller's to surface. */
      const hid = await contentRoutes.adminSetLinkHidden.run({ body: { hidden }, session });
      if (!hid.ok) return hid;
      return ok({ applied: true, registry: hid.registry, ...counted });
    },
  },

'''
edit(CONTENT, "content.mjs - adminImportContacts and adminImportLinks (new)",
     CONTENT_ANCHOR, CONTENT_NEW + CONTENT_ANCHOR)

# ============================================================ 3 . the three importers now exist
# The two halves write the flag differently - yearsetup.mjs is a json.dumps block, app.js is
# hand-aligned - so both spellings are anchored literally rather than guessed at.
for area, action, pad in (("training", "adminImportTrainingPlan", 2),
                          ("links", "adminImportLinks", 9),
                          ("contacts", "adminImportContacts", 6)):
    edit(YS, "yearsetup.mjs - %s's importer exists now" % area,
         '"action": "%s",\n    "exists": false' % action,
         '"action": "%s",\n    "exists": true' % action)
    edit(APP, "app.js - %s's importer exists now (the client's copy)" % area,
         'action: "%s",%sexists: false' % (action, " " * pad),
         'action: "%s",%sexists: true' % (action, " " * pad))

# ============================================================ 4 . the Mock, all three
MOCK_ANCHOR = '      if (action === "adminSaveContacts") {\n'
MOCK_NEW = r'''      /* ===== SOY-4, 26 August 2026 - THE THREE IMPORTERS, MOCK HALF ==========================
         CLAUDE.md rule 2: same shapes, same tiers, same sentences as netlify/actions/*.mjs.
         These sit BELOW the director gate, so position makes them admin; the links one lifts
         itself, in its own block, for the reason written there.

         NOTHING IN THIS COMMENT MAY NAME A TIER. gates/parity.mjs reads a Mock handler's tier
         out of the text between an action's first mention and the next one, and the handler
         directly above this block is `sheetUrl` - so a tier word here is read as sheetUrl's.
         Writing one here turned parity red with "sheetUrl: the Netlify function says admin,
         the Mock says super", which is a true finding about a comment and a false one about
         sheetUrl. The words belong inside the handler they describe. */
      if (action === "adminImportTrainingPlan") {
        return (function () {
          var grid = csvRows(String(p.csv || ""));
          if (!grid.length) return done({ ok: false, error: fmt("srv:general:nothing-to-save", "Nothing to save.") });
          var head = grid[0].map(function (h) { return String(h == null ? "" : h).trim().toLowerCase(); });
          var at = function (n) { return head.indexOf(n); };
          var iId = at("id"), iTitle = at("title"), iReq = at("required"), iDue = at("due"), iNote = at("note");
          if (iId < 0) return done({ ok: false, error: fmt("srv:soy:training-header",
            "Unable to Read the Training Sheet. Download the spreadsheet again.") });
          var cur = s.trainingPlan || {}, plan = {}, problems = [];
          var created = 0, updated = 0, unchanged = 0;
          grid.slice(1).forEach(function (row, n) {
            if (!row || !row.length || row.every(function (c) { return !String(c == null ? "" : c).trim(); })) return;
            var cell = function (i) { return i < 0 ? null : String(row[i] == null ? "" : row[i]).trim(); };
            var id = cell(iId);
            if (!id) { problems.push({ row: n + 2, message: fmt("srv:soy:training-needs-id",
              "Row {row} needs an id. A training requirement is added on the Training screen, not in this file.",
              { row: n + 2 }) }); return; }
            var want = {};
            if (iTitle >= 0) want.title = cell(iTitle);
            if (iReq >= 0) want.off = /^(no|false|0|off)$/i.test(cell(iReq) || "");
            if (iDue >= 0) want.due = cell(iDue);
            if (iNote >= 0) want.note = cell(iNote);
            var was = cur[id];
            if (!was) created++;
            else {
              var same = Object.keys(want).every(function (k) {
                if (k === "off") return !!was.off === !!want.off;
                return String(was[k] == null ? "" : was[k]) === String(want[k] == null ? "" : want[k]);
              });
              if (same) unchanged++; else updated++;
            }
            plan[id] = want;
          });
          var counted = { created: created, updated: updated, unchanged: unchanged,
                          rejected: problems.length, problems: problems };
          if (!p.apply) return done(Object.assign({ ok: true, preview: true, applied: false }, counted));
          if (!Object.keys(plan).length) return done({ ok: false, error: fmt("srv:general:nothing-to-save", "Nothing to save.") });
          Object.keys(plan).forEach(function (id) {
            s.trainingPlan[id] = Object.assign({}, s.trainingPlan[id] || {}, plan[id]);
          });
          put(s);
          return done(Object.assign({ ok: true, preview: true, applied: true, plan: s.trainingPlan }, counted));
        })();
      }

      if (action === "adminImportContacts") {
        return (function () {
          var grid = csvRows(String(p.csv || ""));
          if (!grid.length) return done({ ok: false, error: fmt("srv:general:nothing-to-save", "Nothing to save.") });
          var head = grid[0].map(function (h) { return String(h == null ? "" : h).trim().toLowerCase(); });
          var at = function (n) { return head.indexOf(n); };
          var iId = at("id"), iNeed = at("need");
          if (iId < 0 || iNeed < 0) return done({ ok: false, error: fmt("srv:soy:contacts-header",
            "Unable to Read the Contacts Sheet. Download the spreadsheet again.") });
          var cur = (s.contacts && s.contacts.contacts) || [];
          var before = {}; cur.forEach(function (c) { before[String(c.id || "")] = c; });
          var contacts = [], problems = [], created = 0, updated = 0, unchanged = 0;
          grid.slice(1).forEach(function (row, n) {
            if (!row || !row.length || row.every(function (c) { return !String(c == null ? "" : c).trim(); })) return;
            var cell = function (i) { return i < 0 ? "" : String(row[i] == null ? "" : row[i]).trim(); };
            var need = cell(iNeed);
            if (!need) { problems.push({ row: n + 2, message: fmt("srv:soy:contacts-needs-need",
              "Row {row} needs a need. That is the words a member reads on the card.", { row: n + 2 }) }); return; }
            var one = { id: cell(iId), need: need, area: cell(at("area")), url: cell(at("url")),
                        urlLabel: cell(at("urllabel")), tone: cell(at("tone")), role: cell(at("role")),
                        kind: cell(at("kind")),
                        match: cell(at("match")).split(";").map(function (x) { return x.trim(); }).filter(Boolean) };
            contacts.push(one);
            var was = before[one.id];
            if (!was) { created++; return; }
            var same = ["need", "area", "url", "urlLabel", "tone", "role", "kind"].every(function (k) {
              return String(was[k] == null ? "" : was[k]) === String(one[k] == null ? "" : one[k]);
            }) && (was.match || []).join("|") === one.match.join("|");
            if (same) unchanged++; else updated++;
          });
          var removed = cur.filter(function (c) {
            return !contacts.some(function (x) { return x.id && x.id === String(c.id || ""); }); }).length;
          var counted = { created: created, updated: updated, unchanged: unchanged,
                          rejected: problems.length, problems: problems,
                          preview: { added: new Array(created), changed: new Array(updated),
                                     removed: new Array(removed) } };
          if (!p.apply) return done(Object.assign({ ok: true, applied: false }, counted));
          if (!contacts.length) return done({ ok: false, error: fmt("srv:general:nothing-to-save", "Nothing to save.") });
          return Mock("adminSaveContacts", { contacts: contacts }).then(function (r) {
            if (!r.ok) return r;
            return Object.assign({ ok: true, applied: true }, counted);
          });
        })();
      }

      if (action === "adminImportLinks") {
        return (function () {
          /* SUPER ADMIN ONLY, because applying it calls the hidden-setter, which is super admin
             only - an importer that could refuse itself halfway is worse than one a director
             cannot open. */
          if (tierOf() !== "super") return done({ ok: false, error: fmt("srv:general:super-only",
            "Only a super admin can change the link registry.") });
          var grid = csvRows(String(p.csv || ""));
          if (!grid.length) return done({ ok: false, error: fmt("srv:general:nothing-to-save", "Nothing to save.") });
          var head = grid[0].map(function (h) { return String(h == null ? "" : h).trim().toLowerCase(); });
          var at = function (n) { return head.indexOf(n); };
          var iId = at("id"), iLabel = at("label"), iUrl = at("url");
          if (iId < 0 || iLabel < 0 || iUrl < 0) return done({ ok: false, error: fmt("srv:soy:links-header",
            "Unable to Read the Links Sheet. Download the spreadsheet again.") });
          var stored = s.linkRegistry || { entries: [] };
          var before = {}, used = {};
          (stored.entries || []).forEach(function (e) { before[String(e.id || "")] = e; used[String(e.id || "")] = true; });
          var slug = function (label) {
            var base = String(label || "").toLowerCase().replace(/[^a-z0-9]+/g, "-")
              .replace(/^-+|-+$/g, "").slice(0, 40) || "link";
            var id = base, n = 2;
            while (used[id]) { id = base + "-" + n; n++; }
            used[id] = true; return id;
          };
          var entries = [], hidden = {}, problems = [], created = 0, updated = 0, unchanged = 0;
          grid.slice(1).forEach(function (row, n) {
            if (!row || !row.length || row.every(function (c) { return !String(c == null ? "" : c).trim(); })) return;
            var cell = function (i) { return i < 0 ? "" : String(row[i] == null ? "" : row[i]).trim(); };
            var label = cell(iLabel), url = cell(iUrl);
            if (!label || !url) { problems.push({ row: n + 2, message: fmt("srv:soy:links-needs-both",
              "Row {row} needs a label and an address.", { row: n + 2 }) }); return; }
            var id = cell(iId) || slug(label);
            var one = { id: id, label: label, url: url, short: cell(at("short")), owner: cell(at("owner")) };
            if (before[id] && before[id].lastChecked) one.lastChecked = before[id].lastChecked;
            entries.push(one);
            if (/^(yes|true|1|hidden)$/i.test(cell(at("hidden")))) hidden[id] = true;
            var was = before[id];
            if (!was) { created++; return; }
            var same = ["label", "url", "short", "owner"].every(function (k) {
              return String(was[k] == null ? "" : was[k]) === String(one[k] == null ? "" : one[k]);
            }) && !!was.hidden === !!hidden[id];
            if (same) unchanged++; else updated++;
          });
          var removed = (stored.entries || []).filter(function (e) {
            return !entries.some(function (x) { return x.id === String(e.id || ""); }); }).length;
          var counted = { created: created, updated: updated, unchanged: unchanged,
                          rejected: problems.length, problems: problems,
                          preview: { added: new Array(created), changed: new Array(updated),
                                     removed: new Array(removed) } };
          if (!p.apply) return done(Object.assign({ ok: true, applied: false }, counted));
          if (!entries.length) return done({ ok: false, error: fmt("srv:general:nothing-to-save", "Nothing to save.") });
          /* Save first, then ONE hidden call with the complete map - the same order and the same
             reason as the server half. */
          return Mock("adminSaveLinks", { registry: { entries: entries } }).then(function (r) {
            if (!r.ok) return r;
            return Mock("adminSetLinkHidden", { hidden: hidden }).then(function (h) {
              if (!h.ok) return h;
              return Object.assign({ ok: true, applied: true, registry: h.registry }, counted);
            });
          });
        })();
      }

'''
edit(APP, "app.js - the three importers, Mock half", MOCK_ANCHOR, MOCK_NEW + MOCK_ANCHOR)


def run():
    files, problems = {}, []
    for path, label, old, new in edits:
        if path not in files:
            if not os.path.exists(path):
                problems.append("MISSING FILE  " + path); continue
            files[path] = open(path, encoding="utf-8").read()
        a, b = (new, old) if REVERT else (old, new)
        n = files[path].count(a)
        if n != 1:
            problems.append("ANCHOR x%d    %s\n              in %s"
                            % (n, label, os.path.relpath(path, ROOT)))
            continue
        files[path] = files[path].replace(a, b, 1)
    if problems:
        print("\n  NOTHING WAS WRITTEN. %d anchor(s) did not match exactly once:\n" % len(problems))
        for p in problems: print("    " + p)
        print("\n  Either SOY-4 is already applied, or the source moved and this script is\n"
              "  editing something it does not understand. Re-read before forcing anything.\n")
        sys.exit(1)
    if CHECK:
        print("\n  All %d anchors match exactly once. Nothing written (--check).\n" % len(edits)); return
    for path, text in files.items():
        open(path, "w", encoding="utf-8").write(text)
        print("  wrote  " + os.path.relpath(path, ROOT))
    print("\n  SOY-4 %s. Next:  node ops/build_public.mjs   then   node SOY4-VERIFY.mjs\n"
          % ("reverted" if REVERT else "applied"))

run()
