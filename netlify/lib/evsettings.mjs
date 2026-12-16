/* THE EVENTS SETTINGS (EV-13) — how event cards, the month and the drawings look, set by a super admin in
 * Admin › Events › Event Settings. His answer of 7 Oct 2026 to the Events queue: build the settings screen, with
 * "Double check to make sure these aren't all already done". The choices are the ones QUEUE.md EV-13's Build line
 * names as preferences rather than rules: card size · the highlight's strength (the highlight is decision 24) ·
 * the watermark's strength, size and colour · whether the month starts with Weekly Meetings drawn · whether
 * weekends show · a drawing per area. Super admins only, decision D60. The colour per area is not here: each
 * event type and each event role already picks its colour, in Event Types and Event Roles.
 *
 * WHAT IS STORED IS WHAT SOMEBODY CHANGED, AND NOTHING ELSE. kv `event_settings` holds only the settings a super
 * admin has moved; a Reset takes the entry out, and the page draws the default for anything absent. So the defaults
 * have ONE copy — EV_SET_DEFAULT and LANDMARK_OF_TEAM in repo/assets/js/pages/events.js — and a default changed
 * there reaches every site that never chose otherwise. This file knows only what a setting MAY be.
 *
 * A SAVE NAMES WHAT IT CHANGES and leaves the rest as stored: a choice sets one, `null` puts one back to its
 * default. Two super admins changing two different settings at once therefore never undo each other — the defect
 * ops/p24_listrevert.mjs exists for, avoided here by the shape of the save rather than caught after it.
 *
 * Twin: MOCK_EV_SETTING_CHOICES, mockEvSettingsClean, mockEvSettingsMerge and mockEvSettingsLog in
 * repo/assets/js/app.js. ops/p11_sixfeatures.mjs runs both halves over one set of cases and requires the same
 * answers. */
import { TEAM_IDS } from "./evteam.mjs";
import { EV_LANDMARKS } from "./evmark.mjs";

/* Every setting and its choices, in the order the screen lists them. The page sends a choice back as it was
   given, so a choice's word for a person lives with the page (evSetWord in app.js), never here. */
export const EV_SETTING_CHOICES = {
  cardSize: ["compact", "comfortable"],
  highlightStrength: ["soft", "medium", "strong"],
  watermarkStrength: ["light", "medium", "strong"],
  watermarkSize: ["small", "medium", "large"],
  watermarkColour: ["grey", "red"],
  weeklyMeetingsInMonth: ["off", "on"],
  weekends: ["auto", "show"],
};

const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);

/* A stored row, read back: a setting this build has, holding one of its choices, and per area one of the drawings.
   Anything else is left out on the way out, so a row written by another build, or edited by hand, draws as the
   defaults rather than breaking a card. The order is fixed, so two cleaned rows compare as text. */
export function cleanEvSettings(raw) {
  const r = isObj(raw) ? raw : {};
  const out = {};
  for (const k of Object.keys(EV_SETTING_CHOICES)) {
    if (EV_SETTING_CHOICES[k].includes(r[k])) out[k] = r[k];
  }
  const dw = isObj(r.drawings) ? r.drawings : {};
  const marks = {};
  for (const t of TEAM_IDS) if (EV_LANDMARKS.includes(dw[t])) marks[t] = dw[t];
  if (Object.keys(marks).length) out.drawings = marks;
  return out;
}

/* A save applied to what is stored. Answers { settings } or { problem }, and a problem changes nothing:
     "empty"    nothing was named;
     "key"      a setting this build does not have;
     "choice"   a value that is not one of that setting's choices;
     "team"     an area that is not one of the eight;
     "drawing"  a drawing that is not one of the eleven. */
export function mergeEvSettings(stored, change) {
  if (!isObj(change) || !Object.keys(change).length) return { problem: "empty" };
  const next = cleanEvSettings(stored);
  for (const k of Object.keys(change)) {
    const v = change[k];
    if (k === "drawings") {
      if (!isObj(v) || !Object.keys(v).length) return { problem: "empty" };
      const marks = { ...(next.drawings || {}) };
      for (const t of Object.keys(v)) {
        if (!TEAM_IDS.includes(t)) return { problem: "team" };
        if (v[t] == null || v[t] === "") delete marks[t];
        else if (EV_LANDMARKS.includes(v[t])) marks[t] = v[t];
        else return { problem: "drawing" };
      }
      next.drawings = marks;
      continue;
    }
    if (!Object.prototype.hasOwnProperty.call(EV_SETTING_CHOICES, k)) return { problem: "key" };
    if (v == null || v === "") delete next[k];
    else if (EV_SETTING_CHOICES[k].includes(v)) next[k] = v;
    else return { problem: "choice" };
  }
  return { settings: cleanEvSettings(next) };
}

/* What Change History is told: each setting the save named, before and after, null for the default — so the line
   reads "changed the card size from the default to Comfortable". A drawing sits one level under its area, which
   Change History reads as that area's drawing. */
export function evSettingsLog(was, now, change) {
  const prev = {}, next = {};
  for (const k of Object.keys(change)) {
    if (k === "drawings") {
      prev.drawings = {}; next.drawings = {};
      for (const t of Object.keys(change.drawings)) {
        prev.drawings[t] = { drawing: (was.drawings || {})[t] || null };
        next.drawings[t] = { drawing: (now.drawings || {})[t] || null };
      }
    } else { prev[k] = was[k] || null; next[k] = now[k] || null; }
  }
  return { prev, next };
}
