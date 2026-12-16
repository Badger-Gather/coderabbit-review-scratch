/* choices.mjs — ADMIN → DROPDOWN OPTIONS. DROPDOWN-20OCT, 20 October 2026.
 *
 * His report of 20 October 2026 asked for "a central Admin → Dropdown options manager": the answers a roster field's
 * list offers, kept in the shared backend, each with a label and a place in the order, retired without erasing the
 * records that hold it, every change in Change History and every change authorised here. What a list IS — its
 * built-in answers, the stored ones, how a value matches — is netlify/lib/choices.mjs; this file reads and changes
 * the stored half.
 *
 * WHAT CANNOT BE ADDED. A `fixed` field (Member type, Peer facilitator) keeps its built-in answers only, because the
 * directory, the org chart and training recognise those words and no others. Permission and SPILL role are not pick
 * fields at all: they are capabilities, with their own controls and their own tiers, and a list here can never grant
 * one. Both are refused by name.
 *
 * Tier `admin` to read and to change: a director edits these fields on a person, so a director keeps the list they
 * choose from. His ruling of 24 Oct 2026, asked whether only super admins should add, rename or hide a choice:
 * "Directors too, as built".
 *
 * Twin: the Mock's adminChoices and adminSaveChoice in repo/assets/js/app.js.
 */

import { sql } from "../lib/db.mjs";
import { kvGet, kvSet } from "../lib/store.mjs";
import { plain } from "../lib/sanitize.mjs";
import { FIELDS } from "../lib/fields.mjs";
import { CHOICE_KEY, CHOICE_MAX, CHOICE_LIMIT, choiceKey, pickField, choiceList } from "../lib/choices.mjs";
import { fmtSrv } from "../lib/srvtext.mjs";

const ok = (extra = {}) => ({ ok: true, ...extra });
const no = (error) => ({ ok: false, error });

const fmt = fmtSrv; /* PLAT-C2 Build 2 — the runtime path for server messages: netlify/lib/srvtext.mjs */

const MSG = {
  noList: () => fmt("srv:choices:no-list", "Unable to Save. That field has no list to change."),
  fixed: (label) => fmt("srv:choices:fixed", "Unable to Save. {label} has a fixed list.", { label }),
  blank: () => fmt("srv:choices:blank", "Unable to Save. Write the choice."),
  long: () => fmt("srv:choices:long", "Unable to Save. A choice is at most {max} characters.", { max: CHOICE_MAX }),
  dup: (label, choice) => fmt("srv:choices:duplicate", "Unable to Save. {label} already has \"{choice}\".", { label, choice }),
  dupOff: (choice) => fmt("srv:choices:duplicate-hidden", "Unable to Save. \"{choice}\" is hidden. Show it instead.", { choice }),
  full: (label) => fmt("srv:choices:full", "Unable to Save. {label} holds {limit} choices, the most it can.", { label, limit: CHOICE_LIMIT }),
  missing: () => fmt("srv:choices:missing", "Unable to Save. That choice is no longer on the list. Reload Dropdown Options."),
  last: (label) => fmt("srv:choices:last", "Unable to Hide. {label} needs at least one choice.", { label }),
  op: () => fmt("srv:choices:op", "Unable to Save. Choose add, rename, hide, show or move."),
};

/* What a Change History row says, beside the list's name as its target: the choice as the list shows it. Before and
   after are keyed by that choice and hold the one thing that moved — its words, shown or hidden, its place — so the
   row reads "<choice> changed" with old and new side by side. */
const LOG = {
  add: (choice) => fmt("srv:choices:log-add", "Added \"{choice}\"", { choice }),
  label: (from, to) => fmt("srv:choices:log-rename", "Renamed \"{from}\" to \"{to}\"", { from, to }),
  hide: (choice) => fmt("srv:choices:log-hide", "Hid \"{choice}\"", { choice }),
  show: (choice) => fmt("srv:choices:log-show", "Showed \"{choice}\"", { choice }),
  move: (choice, from, to) => fmt("srv:choices:log-move", "Moved \"{choice}\" from {from} to {to}", { choice, from, to }),
};

/* The fields this pane manages, in the registry's order: every pick field but the fixed ones. */
const MANAGED = () => FIELDS.filter((f) => f.pick && f.pick !== "fixed");

/* How many records hold each value, retired accounts included — a retired choice is still on them. Counted by the
   choice's spelling, so "staff" and "Staff" are one. Values held that no choice names come back as `others`, which
   is how a director finds a legacy spelling to add. */
function inUse(rows, field, list) {
  const n = new Map(), others = new Map();
  for (const r of rows) {
    const raw = String(((r.profile || {})[field.key]) == null ? "" : r.profile[field.key]).trim();
    if (!raw) continue;
    const hit = list.find((c) => choiceKey(c.v) === choiceKey(raw) || choiceKey(c.l) === choiceKey(raw));
    if (hit) n.set(hit.v, (n.get(hit.v) || 0) + 1);
    else others.set(raw, (others.get(raw) || 0) + 1);
  }
  return {
    choices: list.map((c) => ({ ...c, n: n.get(c.v) || 0 })),
    others: [...others.entries()].map(([v, k]) => ({ v, n: k })).sort((a, b) => b.n - a.n || a.v.localeCompare(b.v)),
  };
}

async function readAll() {
  const stored = await kvGet(CHOICE_KEY, {});
  return stored && typeof stored === "object" && !Array.isArray(stored) ? stored : {};
}

export const choicesRoutes = {
  /* The lists, with how many records hold each choice. A READ: it writes nothing. */
  adminChoices: {
    tier: "admin",
    async run() {
      const stored = await readAll();
      const rows = await sql`SELECT profile FROM people`;
      return ok({
        fields: MANAGED().map((f) => ({ key: f.key, label: f.label, pick: f.pick, ...inUse(rows, f, choiceList(f, stored)) })),
        max: CHOICE_MAX,
      });
    },
  },

  /* One change to one field's list. `op` is add (label), label (value, label), hide, show (value) or move (value,
     dir -1 or 1). A value never changes once added, so no op rewrites a record. */
  adminSaveChoice: {
    tier: "admin",
    async run({ body }) {
      const key = String((body && body.field) || "");
      const field = pickField(key);
      if (!field) return no(MSG.noList());
      if (field.pick === "fixed") return no(MSG.fixed(field.label));
      const op = String(body.op || "");
      const stored = await readAll();
      const list = choiceList(field, stored).map((c) => ({ v: c.v, l: c.l, ...(c.off ? { off: true } : {}) }));
      const at = list.findIndex((c) => c.v === String(body.value || ""));
      const typed = plain(body.label, 400).replace(/\s+/g, " ").trim();
      const clash = (except) => list.find((c, i) => i !== except && (choiceKey(c.v) === choiceKey(typed) || choiceKey(c.l) === choiceKey(typed)));
      let prev = {}, next = {}, summary = "";
      if (op === "add") {
        if (!typed) return no(MSG.blank());
        if (typed.length > CHOICE_MAX) return no(MSG.long());
        const c = clash(-1);
        if (c) return no(c.off ? MSG.dupOff(c.l) : MSG.dup(field.label, c.l));
        if (list.length >= CHOICE_LIMIT) return no(MSG.full(field.label));
        list.push({ v: typed, l: typed });
        next = { added: typed }; summary = LOG.add(typed);
      } else if (op === "label") {
        if (at < 0) return no(MSG.missing());
        if (!typed) return no(MSG.blank());
        if (typed.length > CHOICE_MAX) return no(MSG.long());
        const c = clash(at);
        if (c) return no(c.off ? MSG.dupOff(c.l) : MSG.dup(field.label, c.l));
        if (typed === list[at].l) return ok({ field: key, unchanged: true });
        prev = { [list[at].l]: list[at].l }; next = { [list[at].l]: typed }; summary = LOG.label(list[at].l, typed);
        list[at] = { ...list[at], l: typed };
      } else if (op === "hide" || op === "show") {
        if (at < 0) return no(MSG.missing());
        const off = op === "hide";
        if (!!list[at].off === off) return ok({ field: key, unchanged: true });
        if (off && field.pick === "closed" && list.filter((c) => !c.off).length <= 1) return no(MSG.last(field.label));
        prev = { [list[at].l]: off ? "shown" : "hidden" }; next = { [list[at].l]: off ? "hidden" : "shown" };
        summary = off ? LOG.hide(list[at].l) : LOG.show(list[at].l);
        if (off) list[at] = { ...list[at], off: true }; else { const { off: _drop, ...rest } = list[at]; list[at] = rest; }
      } else if (op === "move") {
        if (at < 0) return no(MSG.missing());
        const to = body.dir === "top" ? 0 : body.dir === "bottom" ? list.length - 1 : at + (Number(body.dir) < 0 ? -1 : 1);
        if (to < 0 || to >= list.length) return ok({ field: key, unchanged: true });
        prev = { [list[at].l]: at + 1 }; next = { [list[at].l]: to + 1 }; summary = LOG.move(list[at].l, at + 1, to + 1);
        const [c] = list.splice(at, 1); list.splice(to, 0, c);
      } else {
        return no(MSG.op());
      }
      await kvSet(CHOICE_KEY, { ...stored, [key]: list });
      const rows = await sql`SELECT profile FROM people`;
      return ok({ field: key, ...inUse(rows, field, choiceList(field, { [key]: list })),
                  _log: { target: field.label, summary, prev, next } });
    },
  },
};
