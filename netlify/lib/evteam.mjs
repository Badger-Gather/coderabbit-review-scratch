/* evteam.mjs — WHICH TEAM OWNS AN EVENT, decided once, at save, and STORED on the record.
 *
 * Fourth file on the pattern netlify/lib/evtime.mjs set, and it exists for the same reason the
 * other three do: a rule that lived in the browser, was recomputed on every paint, and had no
 * single answer anybody could point at.
 *
 * WHAT WAS THERE BEFORE, and why it had to go (B2, 11 August 2026).
 * `evOwner()` in repo/assets/js/app.js worked the colour out on EVERY RENDER: it substring-
 * matched the event type's id AND its label, then substring-matched the primary contact's
 * free-text `directorate` cell, then fell to grey. Two consequences, both real:
 *
 *   · RENAMING A TYPE RE-COLOURED EVERY EVENT THAT USED IT. A director editing the taxonomy —
 *     "Craft Night" to "Making Night" — changed nothing on any event record and every one of
 *     those cards changed colour. Reproduced against the running backend before this file was
 *     written: type `t1` labelled "Craft Night" coloured `craft`; relabelled "Making Night",
 *     the same untouched record coloured `other`.
 *   · A PROGRAMS CONTACT LANDED ON GREY. Programs owns two of the seven teams (Craft Nights and
 *     Workshops) and no ruling says which, so the old chain deliberately did not map it — and
 *     the event had no way to be told, because the value was never stored to correct.
 *
 * The approved prototype stores it: `{…, tm:"craft", …}` with `tm(e){return TEAM[e.tm]||TEAM.other;}`.
 * So does this. The colour is a FACT ABOUT THE EVENT, written on the record at save time by the
 * chain below, and correctable afterwards — which is the half the old code could never have.
 *
 * DERIVED SERVER-SIDE, NEVER TAKEN FROM THE CLIENT AS THE SOLE SOURCE. An incoming `team` is
 * honoured only when it is one of the seven ids — a director's explicit choice, checked against
 * the closed set. Anything else, including absent, is derived here.
 */

/* THE SEVEN, and they are the seven ownership hues. Byte-for-byte the ids the stylesheet's
   --own-* pairs and the prototype's TEAM table use (repo/assets/css/intranet.css). `other` is
   last because it is the answer when nothing else answered, not a team anybody is on. */
export const TEAM_IDS = ["ws", "workshops", "craft", "eng", "biz", "exec", "training", "other"];
export const TEAM_OTHER = "other";

/* An id, exactly, or nothing. The same shape as areaId() in netlify/lib/store.mjs and for the
   same reason S2 gave: this decides what a member sees, so it is a membership test against a
   closed set and never a substring match on something somebody typed. */
export function teamId(raw) {
  const t = String(raw == null ? "" : raw).trim().toLowerCase();
  return TEAM_IDS.includes(t) ? t : "";
}

/* AREA → TEAM. The five area ids (netlify/lib/store.mjs AREA_IDS) against the seven teams.
 *
 * `programs` IS DELIBERATELY ABSENT AND THAT IS A DECISION, NOT A GAP. Programs owns Craft
 * Nights AND Workshops — two of the seven — and nothing rules which one a Programs contact's
 * event belongs to. The type answers it whenever the type knows (a craft night is a craft
 * night); when the type does not know, the event keeps whatever it already had, and failing
 * that it is `other` and a director can set it once, explicitly, and it STAYS set. That is the
 * fix for "a Programs contact lands on grey": not a better guess, a value that can be
 * corrected. Guessing craft-or-workshops here would put half of Programs' events under the
 * wrong banner with nothing on screen to say so.
 *
 * Read from `profile.area` — the explicit assignment S2 introduced — never from the free-text
 * `directorate` cell the old chain matched by substring. */
export const TEAM_OF_AREA = {
  engagement: "eng",
  wellness: "ws",
  business: "biz",
  /* Badger SPILL maps to `training` and NOT to a team of its own. His ruling of 24 August 2026
     was two blues kept apart: the SPILL directorate wears --own-spill and Student Supporter
     Training EVENTS keep --own-training. An event is a training session or a SPILL meeting, so
     it belongs on the training hue; the page it is announced on belongs on the other. An eighth
     team would have put the two blues side by side on one card, which is the reading he was
     warned about and the one thing this mapping avoids. */
  spill: "training",
  executive: "exec",
};

/* WHAT AN EVENT TYPE SAYS, in two steps.
 *
 * 1. The type record's OWN `team`, if it names one. `adminSaveEventTaxonomies` stores it, so a
 *    type invented next term is coloured by the person who invents it and nothing has to be
 *    inferred from what they called it.
 * 2. Failing that, the keyword rule the browser used, over the type's id and its label.
 *
 * Step 2 is the rule this file replaces, kept as a FALLBACK and run ONCE PER SAVE rather than
 * once per paint — which is the whole difference. Every type shipped today (`craft`,
 * `workshop`, `peergroup`, `tabling`, `hub`, `meeting`, plus the server defaults) resolves
 * through it exactly as it did, so nothing re-colours on the day this ships; and once a type
 * carries an explicit team, step 1 answers and the keywords stop mattering for it.
 *
 * `types` is the taxonomy as stored: [{ id, label, tone, hidden, team }]. */
export function teamOfType(typeIdRaw, types) {
  const id = String(typeIdRaw == null ? "" : typeIdRaw).trim();
  if (!id) return "";
  const rec = (types || []).find((t) => t && String(t.id) === id);
  /* `hue` — THE COLOUR OVERRIDE, added 16 September 2026 on his instruction: "greater control
     and override on changing the different colors on the event settings, types and roles".
     Until today a type's colour WAS its owning team, so a Workshop run by Programs could not be
     drawn in any colour but Workshops' — there was no way to say "this one is owned there and
     painted differently". `hue` is that sentence, and it comes first because an override that
     loses to the thing it overrides is not one.
     IT IS A TEAM ID, NOT A COLOUR. The seven ownership hues are the site's whole palette and
     their --own-* pairs already exist in the stylesheet; letting this field hold a hex would be
     the seventh copy of the hue table that every other file here refuses to make. `teamId()`
     rejects anything outside the closed set, so a bad value falls through to the team rather
     than painting nothing.
     NOT `tone`. That column still exists on a type record and still holds sticky-tint names
     ("mulberry", "teal") from the shipped defaults. It has had no control and no effect since
     the tone column was deleted on 19 August 2026 and is left alone here rather than
     repurposed, because a field that means one thing in the database and another in the code
     is worse than a dead one. It should be retired in a pass of its own. */
  const painted = teamId(rec && rec.hue);
  if (painted) return painted;
  const declared = teamId(rec && rec.team);
  if (declared) return declared;

  const s = `${id} ${String((rec && rec.label) || "")}`.toLowerCase();
  if (!s.trim()) return "";
  if (s.includes("craft")) return "craft";
  if (s.includes("workshop")) return "workshops";
  if (s.includes("peer") || s.includes("training") || s.includes("wellness")) return "ws";
  if (s.includes("exec")) return "exec";
  if (s.includes("business") || s.includes("financ") || s.includes("operation")) return "biz";
  if (s.includes("engagement") || s.includes("outreach")) return "eng";
  return "";
}

/* THE CHAIN, and the order is decision 18's: an explicit choice, then the type, then the
 * primary contact's assigned area, then WHAT THE RECORD ALREADY HAD, then `other`.
 *
 * The "what it already had" rung is the merge rule netlify/lib/evmark.mjs states in full: fall
 * back to the record, never to a constant. Without it, a partial spreadsheet import that
 * mentions neither the type nor the contact would reset every event's colour to grey — which
 * is exactly the class of silent reset the scope and highlight fields were written to avoid.
 *
 *   incoming      what this save asked for (a director's choice, or nothing)
 *   type          the event's type id, AFTER the merge with the stored record
 *   previousType  the type the stored record carried BEFORE this save
 *   types         the taxonomy, so a type can declare its own team
 *   contactArea   areaOf(the primary contact's profile) — "" when there is no contact, when
 *                 nobody on the roster matches, or when nobody has assigned them an area
 *   previous      the team the stored record already carried
 *
 * WHY `previousType` IS IN THIS LIST, and it is the rung that makes the field usable rather
 * than merely stored. An event whose team is already decided is left alone unless THE TYPE
 * ITSELF MOVED. Without that test the two halves of B2 fight each other:
 *   · re-derive every save, and the next spreadsheet import silently wipes a team a director
 *     set by hand, because the file has no `team` column to say otherwise (and it should not
 *     have one — a colour is not a spreadsheet cell);
 *   · never re-derive, and changing an event's type from Craft Night to Workshop leaves the
 *     card the wrong colour with nothing on screen to explain it.
 * Testing the type is what tells the two apart: a save that moves the type is asking the
 * question again, and a save that does not is not. `team` is not in EV_COLS, so on the file
 * path `incoming` is only ever the record's own stored value riding along on the merge — this
 * rung is what stops that being read as a fresh instruction.
 */
export function deriveTeam({ incoming, type, previousType, types, contactArea, previous } = {}) {
  const chosen = teamId(incoming);
  const held = teamId(previous);
  if (chosen && chosen !== held) return chosen;
  if (held && String(type || "") === String(previousType || "")) return held;
  const byType = teamOfType(type, types);
  if (byType) return byType;
  const byArea = TEAM_OF_AREA[String(contactArea || "").trim().toLowerCase()] || "";
  if (byArea) return byArea;
  return held || TEAM_OTHER;
}
