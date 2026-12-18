/* Editable-text actions (multi-campus Phase 5, editable-text addendum).
 * Reading the lines is open to the console's own page before sign-in —
 * display wording only, nothing else — so the sign-in screen itself can
 * be drawn with the current lines; the page is normally served with the
 * lines already in it (app.mjs). Changing a line takes a ready session:
 * a named platform admin, acting under their own name, with the edit and
 * the reset both audited. No save asks for a reason, and no save is
 * refused over placeholders — they are listed as information only. */

import { allTexts, refreshTexts, listTextState, setText, resetText } from "./text.mjs";

export const TEXT_ACTIONS = {
  "console.text.get": {
    auth: "public",
    run: async ({ db }) => {
      await refreshTexts(db);
      return { texts: allTexts() };
    },
  },
  "console.text.list": {
    auth: "ready",
    run: async ({ db }) => listTextState(db),
  },
  "console.text.set": {
    auth: "ready",
    run: async ({ db, admin, body }) => setText(db, { key: String(body.key || ""), value: body.value, actor: admin.name }),
  },
  "console.text.reset": {
    auth: "ready",
    run: async ({ db, admin, body }) => resetText(db, { key: String(body.key || ""), actor: admin.name }),
  },
};
