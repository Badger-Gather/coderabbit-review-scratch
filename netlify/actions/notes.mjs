/* Notes mode (15 November 2026): the shared list of notes editors pin to pages from the on-page
 * editor (site/assets/js/lib/edit-layer.js), so the notes can be copied as one block and handed to
 * whoever fixes the words. The list is one array in the versioned settings store under
 * `editor.notes` — outside the content system, so a note can never change what a visitor sees, and
 * no publish carries one.
 *
 * Every write carries the store version the editor loaded and is refused when it has moved, so two
 * editors noting at once cannot silently drop each other's notes. A note's author is the signed-in
 * editor, read from the people table — never taken from the request — and a note keeps its first
 * author, its creation time and its creation fingerprint however often its words are edited: the
 * fingerprint is what the note is checked against, so editing a note must not clear it.
 *
 * Beside the list, each editor has a copied marker of their own (the settings key
 * `editor.notes.copied.<person id>`, ruled by netlify/lib/settings.mjs): the notes they last
 * copied, as { noteId: hash of the note's words }, written by notesMarkCopied when they copy and
 * carried back on notesList, so the editor can mark another editor's notes as new until they are
 * copied. The marker holds hashes, never note text; the hash is of the words because an edit
 * keeps a note's creation time, so only the words say whether a note changed since it was
 * copied. The marker is keyed to the sign-in, so it follows the editor across devices. */

import { SpillError } from "../lib/errors.mjs";
import { setSetting, getSetting, editorNotesCopiedKey } from "../lib/settings.mjs";
import { mayAddNotes } from "../lib/roles.mjs";

const KEY = "editor.notes";
const NOTE_ELS = ["page heading", "heading", "card heading", "button", "link", "image", "field", "list", "text"];

async function load(db) {
  const r = await db.query(`SELECT value, version FROM settings WHERE key = $1`, [KEY]);
  return r.rows.length ? { notes: r.rows[0].value, version: Number(r.rows[0].version) } : { notes: [], version: 0 };
}

async function authorName(db, principal) {
  const p = (await db.query(`SELECT name FROM people WHERE id = $1`, [principal.personId])).rows[0];
  return (p && p.name) || "";
}

/* The caller's copied marker: which notes they last copied, and the words those notes had then.
 * Anything unreadable reads as an empty marker — every other editor's note then counts as new
 * once, which is the safe direction to be wrong in. */
async function loadCopied(db, principal) {
  const v = await getSetting(db, editorNotesCopiedKey(principal.personId), null);
  return v && typeof v === "object" && !Array.isArray(v) ? v : {};
}

/* The marker as sent, tidied to its shape: note ids, and the 16-hex word hashes the browser
 * computed at copy time. The settings rule validates it again before anything is stored. */
function cleanCopied(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new SpillError("request.invalid", "the copied marker is required");
  const entries = Object.entries(raw);
  if (entries.length > 500) throw new SpillError("request.invalid", "the copied marker is too large");
  const out = {};
  for (const [id, hash] of entries) {
    if (!/^[A-Za-z0-9_-]{1,40}$/.test(id) || !/^[a-f0-9]{16}$/.test(String(hash))) {
      throw new SpillError("request.invalid", "the copied marker is malformed");
    }
    out[id] = String(hash);
  }
  return out;
}

const clamp01 = (v) => { const n = Number(v); return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0; };
const str = (v, max) => String(v == null ? "" : v).slice(0, max);

/* The note as sent, tidied to the record's shape. The settings rule validates the whole array again
 * before anything is stored, so a field this tidying missed still cannot reach the store. */
function cleanNote(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new SpillError("request.invalid", "a note is required");
  const page = raw.page && typeof raw.page === "object" ? raw.page : {};
  const anchor = raw.anchor && typeof raw.anchor === "object" ? raw.anchor : {};
  const pos = raw.pos && typeof raw.pos === "object" ? raw.pos : {};
  const state = raw.state === "cleared" ? "cleared" : "open";
  const note = {
    id: str(raw.id, 40),
    site: "spill",
    page: { name: str(page.name, 120), route: str(page.route, 300) },
    anchor: {
      kind: anchor.kind === "selector" ? "selector" : "copy-key",
      id: str(anchor.id, 300),
      text: str(anchor.text, 80),
      el: NOTE_ELS.includes(anchor.el) ? anchor.el : "text",
    },
    selector: str(raw.selector, 600),
    pos: { dx: clamp01(pos.dx), dy: clamp01(pos.dy) },
    text: str(raw.text, 2000),
    author: str(raw.author, 120),
    createdAt: str(raw.createdAt, 40),
    fingerprint: str(raw.fingerprint, 16),
    state,
    clearedAt: state === "cleared" ? (str(raw.clearedAt, 40) || new Date().toISOString()) : null,
  };
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(note.id)) throw new SpillError("request.invalid", "the note has no usable id");
  if (!/^[a-f0-9]{16}$/.test(note.fingerprint)) throw new SpillError("request.invalid", "the note has no fingerprint");
  if (!note.page.route) throw new SpillError("request.invalid", "the note has no page");
  if (note.state === "open" && !note.text.trim()) throw new SpillError("request.invalid", "the note is empty");
  return note;
}

async function save(db, principal, notes, version) {
  const next = await setSetting(db, KEY, notes, { actorId: principal.personId, expectedVersion: version });
  return { notes, version: next };
}

export const notesActions = {
  /* The whole list: notes are shared work, and the author rides on each note. Reading is open
   * to the editors, and to the coordinators and the Associate Director who may add
   * (roles.mjs › mayAddNotes; the owner, 24 November 2026): the list is part of adding — it is
   * where a note is read back, and the pins on the page are drawn from it. The router gate is
   * therefore portal.access and the rule is checked here, as notesSave's is. */
  notesList: {
    auth: "staff", perm: "portal.access", write: false,
    async run({ db, principal }) {
      if (!principal.has("content.edit") && !mayAddNotes(principal)) {
        throw new SpillError("perm.denied", "permission denied", { status: 403 });
      }
      const { notes, version } = await load(db);
      return { notes, version, copied: await loadCopied(db, principal) };
    },
  },

  /* Record what the caller just copied: their marker is replaced by the copied set, so the notes
   * in it stop counting as new for them. The copy itself stays in the browser; this only
   * remembers that it happened. One editor's marker is never another's — the key is the
   * caller's own person id, read from the sign-in, never from the request. */
  notesMarkCopied: {
    auth: "staff", perm: "portal.access",
    async run({ db, principal, body }) {
      // The marker is the caller's own, keyed to their sign-in and read by no one else, so it
      // opens to the same people as the list (notesList, above).
      if (!principal.has("content.edit") && !mayAddNotes(principal)) {
        throw new SpillError("perm.denied", "permission denied", { status: 403 });
      }
      const copied = cleanCopied(body && body.copied);
      await setSetting(db, editorNotesCopiedKey(principal.personId), copied, { actorId: principal.personId });
      return { copied };
    },
  },

  /* Create one note, or update the one with its id. A new note is stamped with its author and its
   * creation time here; an existing note keeps both, and its creation fingerprint, whatever the
   * request says.
   *
   * Adding and editing are different rules (the owner, 23 November 2026): creating a note is open
   * to any coordinator and the Associate Director (roles.mjs › mayAddNotes), on top of the editors
   * who hold content.edit; updating one — including marking it cleared — stays editors only, as do
   * removing and clearing. Reading the list opened to the same people who may add on
   * 24 November 2026 (notesList, above), so every caller who can save here can also read, and a
   * save hands the list back as it does for an editor. The router gate is therefore
   * portal.access and each branch checks its own rule here. */
  notesSave: {
    auth: "staff", perm: "portal.access",
    async run({ db, principal, body }) {
      const { notes, version } = await load(db);
      const incoming = cleanNote(body && body.note);
      const at = notes.findIndex((n) => n.id === incoming.id);
      const editor = principal.has("content.edit");
      if (at === -1) {
        if (!editor && !mayAddNotes(principal)) {
          throw new SpillError("perm.denied", "permission denied", { status: 403 });
        }
        incoming.author = await authorName(db, principal);
        if (!incoming.createdAt) incoming.createdAt = new Date().toISOString();
        notes.push(incoming);
      } else {
        if (!editor) throw new SpillError("perm.denied", "permission denied", { status: 403 });
        incoming.author = notes[at].author;
        incoming.createdAt = notes[at].createdAt;
        incoming.fingerprint = notes[at].fingerprint;
        notes[at] = incoming;
      }
      const saved = await save(db, principal, notes, body && body.version);
      return saved;
    },
  },

  /* Remove one note by hand — an editor withdrawing a note, theirs or another's. Deliberate, one
   * press, no reason asked: the note is the record, so why-recording does not apply. */
  notesRemove: {
    auth: "staff", perm: "content.edit",
    async run({ db, principal, body }) {
      const { notes, version } = await load(db);
      const id = str(body && body.id, 40);
      const next = notes.filter((n) => n.id !== id);
      if (next.length === notes.length) throw new SpillError("not_found", "no such note", { status: 404 });
      return await save(db, principal, next, body && body.version);
    },
  },

  /* Clear all: every note on the site, open and cleared. The editor's two presses happen in the
   * list; by the time this is called, the decision is made. */
  notesClear: {
    auth: "staff", perm: "content.edit",
    async run({ db, principal, body }) {
      return await save(db, principal, [], body && body.version);
    },
  },
};
