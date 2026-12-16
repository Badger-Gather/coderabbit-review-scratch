/* evmark.mjs — the three per-event marks an event record did not have: WHO it is for, WHETHER
 * it stands out, and WHICH DRAWING its card carries.
 *
 * ONE DEFINITION, CALLED FROM BOTH WRITE PATHS, exactly like netlify/lib/evtime.mjs and
 * netlify/lib/evfile.mjs before it: `cleanEvent` calls the normalisers so the stored shape is
 * one thing, and `adminSaveEvent` and `adminImportEvents` call the SAME problem functions so
 * the form and the spreadsheet cannot become two editors with two different ideas of what is
 * allowed. That split has already cost this project twice — a time format that meant two
 * things, and a sign-up cell that meant two things — and both times the looser half was the
 * server.
 *
 * IT RETURNS PROBLEMS, NOT SENTENCES. A problem here is a code and the values it needs
 * (`{ problem: "not-a-scope", text }`); the wording lives in netlify/actions/events.mjs wrapped
 * in fmt(), because that is where the copy tooling looks and where a row number is known.
 *
 *
 * WHY SCOPE EXISTS AT ALL
 * -----------------------
 * Decision 10, 11 August 2026: the month view OPENS on "Whole Team Only", and a per-item switch
 * decides what qualifies. Nothing on the record could answer that question, so the control had
 * nothing to read — and `cleanEvent` drops every key it does not name, so a form field would
 * have been discarded on save with nothing said. Two values and no more: an event is either the
 * whole team's or one team's.
 *
 * THE DEFAULT IS "whole", AND THAT IS A DECISION, not an accident. Every event already on the
 * site was written before this field existed. Defaulting the other way would empty the default
 * month view on the day this ships — every existing event would silently stop qualifying for
 * the view that opens first. An absent value therefore means "the whole team", which is what
 * those events were when somebody wrote them.
 *
 * An absent value taking a default and a WRONG value taking a default are different things.
 * The second is refused by name — see scopeProblem(). A scope that silently corrects itself is
 * a whole-team event quietly becoming a team one, on a page nobody thinks to re-check.
 *
 *
 * WHY THE HIGHLIGHT IS ONE STRING
 * -------------------------------
 * Decision 24: steady, medium, WITH A WORD, up to three at once. Steady and medium are settled
 * for the whole site, not per card, so they are not stored — the prototype's per-card colour
 * picker changes nothing (`--glow-rgb` is declared once in :root and never overridden) and its
 * "let the highlight pulse slowly" setting has no CSS behind it at all. Neither is ported.
 * What is left that genuinely varies per event is the word, so the field IS the word: empty
 * means not highlighted, anything else is the word on the tag.
 */

import { evInstant } from "./evtime.mjs";

/* ------------------------------------------------------------------------------- SCOPE */

/* The two values, exported so the form, the file and the month filter all read one list.
   `whole` — the whole team. Qualifies for the month's "Whole Team Only" opening view.
   `team`  — one team's own event. */
export const EV_SCOPES = ["whole", "team"];
export const EV_SCOPE_DEFAULT = "whole";

/* Coercion, not judgement. Case-folded because a spreadsheet writes "Whole" as readily as
   "whole", and an empty value falls back to what the record already had — which is what makes
   the merge rule hold for a column a file did not carry. */
export function normaliseScope(value, fallback = EV_SCOPE_DEFAULT) {
  const back = EV_SCOPES.includes(String(fallback || "")) ? String(fallback) : EV_SCOPE_DEFAULT;
  const s = String(value == null ? "" : value).trim().toLowerCase();
  if (!s) return back;
  return EV_SCOPES.includes(s) ? s : back;
}

/* The named error. Blank is not a problem — an event that has never been asked the question
   gets the default above. A value that was MEANT to be a scope and is not gets said out loud,
   because the alternative is a silent default, and a silent default here is invisible: the
   event still saves, still renders, and simply stops appearing in the view the month opens on. */
export function scopeProblem(value) {
  const s = String(value == null ? "" : value).trim();
  if (s === "") return null;
  if (EV_SCOPES.includes(s.toLowerCase())) return null;
  return { problem: "not-a-scope", text: s };
}

/* --------------------------------------------------------------------------- HIGHLIGHT */

export const EV_HIGHLIGHT_MAX = 3;
/* A tag on a card, not a sentence. Long enough for "Last chance to sign up" and short enough
   that it cannot push the date block off the card. Truncated rather than refused, following
   every other length cap in cleanEvent — a truncated word is visible on the card the moment
   it is saved, where a blanked one is not. */
export const EV_HIGHLIGHT_WORD_MAX = 24;

/* THE WORD A ONE-CLICK STAND-OUT USES, added 16 September 2026 with the switch on the card.
   Switching a highlight ON from a card has to put SOME word on it — the mark is a word, not a
   flag — and the person pressing a switch has not been asked for one. It lives here, beside
   the cap and the normaliser, because the client's switch, the server's action and the Mock
   all need the same answer and three copies of a default is three defaults. */
export const DEFAULT_HIGHLIGHT_WORD = "Featured";

export function normaliseHighlight(value) {
  return String(value == null ? "" : value)
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, EV_HIGHLIGHT_WORD_MAX);
}

export const isHighlighted = (e) => !!e && normaliseHighlight(e.highlight) !== "";

/* WHICH EVENTS ARE HOLDING THE THREE SLOTS RIGHT NOW.
 *
 * "Up to three AT ONCE" is read literally: at once means simultaneously visible. An event that
 * is over is not standing out at anybody, so it does not hold a slot — otherwise three
 * highlights from last September would block the field forever, and the refusal would name
 * three events nobody can find. A hidden (withdrawn) event does not hold one either, for the
 * same reason: members cannot see it.
 *
 * "Over" is the same instant the purge and the payload use, `evInstant(endDate||date,
 * end||start)`. One nuance, stated rather than hidden: an all-day event carries no time, so
 * its instant is midnight and it frees its slot at the start of its own day rather than the
 * end of it. That errs towards letting a director highlight something, which is the harmless
 * direction. */
export function highlightHolders(list, nowIso) {
  const now = String(nowIso || new Date().toISOString());
  return (list || []).filter((e) => {
    if (!isHighlighted(e)) return false;
    if (e.status === "withdrawn") return false;
    const over = evInstant(e.endDate || e.date, e.end || e.start);
    return !!over && over >= now;
  });
}

/* The named error, and the recovery: which three are in the way. Taking a highlight OFF is
   never refused, and neither is editing the word on an event that already holds a slot — the
   cap is on adding a fourth, not on the existence of a fourth, so restoring a hidden event
   that already carried one is not turned into a failed action a director cannot undo. */
export function highlightCapProblem(list, id, word, nowIso) {
  if (normaliseHighlight(word) === "") return null;
  const others = highlightHolders(list, nowIso).filter((e) => String(e.id) !== String(id || ""));
  if (others.length < EV_HIGHLIGHT_MAX) return null;
  return {
    problem: "cap",
    max: EV_HIGHLIGHT_MAX,
    names: others.slice(0, EV_HIGHLIGHT_MAX).map((e) => String(e.name || e.id)),
  };
}

/* -------------------------------------------------------------------------------- ICON */

/* THE ELEVEN STEMS, AND WHY THE SERVER HOLDS A COPY OF THEM AT ALL.
 *
 * Decision 26c: the event form carries a picker of all eleven campus landmark drawings plus a
 * "?" for random, and random is the default. Dispatch F2 built the picker on 11 August 2026 and
 * could not add this half — `cleanEvent` drops every key it does not name, so a director's
 * choice saved against the LIVE backend was accepted by the form, discarded by the server, and
 * the card went back to the team default on the next paint with nothing said. That is closed
 * here.
 *
 * THE STORED VALUE IS A STEM, never a path and never the image. The drawings are files in
 * repo/assets/img and the preview inlines them while the published site does not, so a path in
 * a record breaks the day either of those changes.
 *
 * THIS LIST IS A COPY of EV_LANDMARKS in repo/assets/js/app.js and that is a divergence risk,
 * so it is CHECKED rather than trusted: ops/_probe_evwire.mjs reads both files and requires the
 * two lists to be the same eleven stems in the same order, and proves that check can fail by
 * taking one out. The alternative — the server importing from a browser bundle — is not
 * available to a Netlify function, and a twelfth drawing is one line in each place.
 *
 * "?" IS NOT RESOLVED HERE, ON PURPOSE. The form resolves it at save, once, so the card keeps
 * the drawing it was given. A server that rolled the dice would roll them again on every later
 * save and the card would change picture behind a director's back. An empty value therefore
 * means "this event has no chosen drawing" and the renderer falls back to the team's default —
 * which is also what an event written before this field existed looks like. */
export const EV_LANDMARKS = ["carillon", "sciencehall", "union", "redgym", "capitol", "bascom",
                             "observatory", "lady", "musichall", "arch", "animals"];

/* Coercion, not judgement, and it falls back to WHAT THE RECORD ALREADY HAD for the same reason
   the scope does: a caller that has never heard of this field must not wipe a director's choice
   by saving an unrelated edit. A stem this build does not know is not an error either — the
   renderer falls back to the team default, so a drawing that gets renamed later degrades to the
   behaviour of an event that never chose one, rather than to a broken image. */
/* ---------- THE FOURTH MARK: IS THIS A BADGER SPILL EVENT ----------
   Ruled 24 August 2026. It is an ADD-ON and not a category and not a team: a Student Supporter
   Training session is a SPILL event, and so is a tabling shift SPILL runs, and so is a social —
   none of which share a category, and all of which keep their own colour.

   THE THREE RUNGS, and they are deliberately the same three deriveTeam() uses:
     1. an explicit true/false from the caller — a director ticked or unticked it;
     2. failing that, whatever the record already had, so a caller that has never heard of this
        field cannot wipe a director's choice by saving an unrelated edit;
     3. failing that, the category: a Student Supporter Training session is SPILL's.
   Rung 3 runs ONCE, at save, and the answer is stored — so a category renamed next term does
   not re-mark every event that used it. That is the whole lesson of evteam.mjs, applied. */
export const SPILL_EVENT_TYPE = "sstraining";
/* THE TEAM ANSWERS RUNG 3, NOT THE ID. It read `typeId === "sstraining"` until 24 August
   2026, which worked for the category this build ships as a DEFAULT and for nothing else:
   `readTypes()` returns the STORED taxonomy whenever one exists, so a site that has ever
   edited its categories never sees the default at all, and a category created in the browser
   takes its id from its label — "SPILL" becomes `spill`, and the auto-fill went silent.
   Reading the team fixes it for any name: a category whose team is Student Supporter Training
   is Badger SPILL's, whatever it is called. `spillTeam` is `teamOfType()`'s answer, which the
   caller already has. Rungs 1 and 2 are unchanged, so an explicit tick still wins and a caller
   that has never heard of the field still cannot wipe a director's choice. */
export const SPILL_EVENT_TEAM = "training";
export function normaliseSpill(value, typeId, previous, spillTeam) {
  if (value === true) return true;
  if (value === false) return false;
  const t = String(value == null ? "" : value).trim().toLowerCase();
  if (t === "true" || t === "yes" || t === "1") return true;
  if (t === "false" || t === "no" || t === "0") return false;
  if (previous === true) return true;
  if (previous === false) return false;
  if (String(spillTeam || "") === SPILL_EVENT_TEAM) return true;
  return String(typeId || "") === SPILL_EVENT_TYPE;
}

export function normaliseIcon(value, fallback = "") {
  const back = EV_LANDMARKS.includes(String(fallback || "")) ? String(fallback) : "";
  const s = String(value == null ? "" : value).trim().toLowerCase();
  if (!s) return back;
  return EV_LANDMARKS.includes(s) ? s : back;
}
