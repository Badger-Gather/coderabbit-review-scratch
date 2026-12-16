/* choices.mjs — WHAT A FIELD'S DROPDOWN OFFERS, and whether a value is one of them.
 *
 * His report of 20 October 2026: Level → Volunteer on a profile saved and the person stayed under Staff, because the
 * profile edited Role level and the directory reads Member type, and both were free text with no list. The fix is
 * a list per field, held in ONE place the server, the Mock and every editor read: the built-in answers in
 * netlify/lib/fields.mjs (`pick`, `choices`) and the ones a director added in Admin → Dropdown Options, stored here
 * under one kv key. NEVER DERIVED FROM THE ROSTER — a value somebody once typed is not thereby an answer.
 *
 * THE SHAPE. kv `fieldChoices` is `{ <field key>: [{ v, l, off? }] }` in the order the list shows. `v` is what a
 * record stores and never changes once added, so renaming a choice never rewrites a record; `l` is what the list
 * shows; `off: true` retires it — it stops being offered and stops being accepted on a new save, and every record
 * that holds it keeps it. A built-in answer the store has not mentioned is appended after the stored ones, so a
 * choice added to fields.mjs next year appears on the day it ships.
 *
 * A `fixed` field is never managed here: its answers are what the directory, the org chart and training read
 * (Staff, Volunteer, Advisor; Yes, No), and an added one would be a value no code recognises. Permission and SPILL
 * role are not pick fields at all — they are capabilities, with their own controls.
 *
 * Twin: choiceListOf() and choiceMatchOf() in repo/assets/js/app.js, which the Mock and the editors share.
 */

import { FIELDS } from "./fields.mjs";

export const CHOICE_KEY = "fieldChoices";
/* The longest label a choice may have — a dropdown row, not a sentence. Twin: CHOICE_MAX in app.js. */
export const CHOICE_MAX = 80;
/* How many choices one field may hold, hidden ones included. Twin: CHOICE_LIMIT in app.js. */
export const CHOICE_LIMIT = 200;

/* Two spellings of one answer are one answer: "associate  director" is "Associate Director". */
export function choiceKey(x) {
  return String(x == null ? "" : x).trim().replace(/\s+/g, " ").toLowerCase();
}

/* The field, when it has a list; null for any other key, which is how Permission and SPILL role are refused. */
export function pickField(key) {
  return FIELDS.find((f) => f.key === key && f.pick) || null;
}

/* The list a field offers, in order: what the store holds, then each built-in answer it has not mentioned. A fixed
   field is its built-ins and nothing else, whatever the store says. */
export function choiceList(field, stored) {
  const builtin = (field && field.choices) || [];
  const isBuiltin = (v) => builtin.some((b) => choiceKey(b) === choiceKey(v));
  if (!field || field.pick === "fixed") return builtin.map((v) => ({ v, l: v, builtin: true }));
  const held = Array.isArray(stored && stored[field.key]) ? stored[field.key] : [];
  const out = [], seen = new Set();
  for (const c of held) {
    const v = String((c && c.v) || "").trim();
    if (!v || seen.has(choiceKey(v))) continue;
    seen.add(choiceKey(v));
    out.push({ v, l: String((c && c.l) || v).trim() || v, ...(c && c.off ? { off: true } : {}), ...(isBuiltin(v) ? { builtin: true } : {}) });
  }
  for (const v of builtin) if (!seen.has(choiceKey(v))) { seen.add(choiceKey(v)); out.push({ v, l: v, builtin: true }); }
  return out;
}

/* The stored spelling of a value, when it names an offered choice by its value or its label; null when it names
   none. A retired choice is not offered, so it does not match — the caller compares with what is stored first, so a
   record that already holds one keeps it. */
export function choiceMatch(field, value, stored) {
  const k = choiceKey(value);
  if (!k) return "";
  const hit = choiceList(field, stored).find((c) => !c.off && (choiceKey(c.v) === k || choiceKey(c.l) === k));
  return hit ? hit.v : null;
}

/* Whether a save must refuse a value that names no choice: a fixed or closed field. An open field takes anything. */
export function choiceClosed(field) {
  return !!field && (field.pick === "fixed" || field.pick === "closed");
}
