/* THE APPLICATION'S OWN SCRIPTS, SERVED — exposure fix 1, 30 November 2026.

   These addresses used to be static files, and anyone who knew them could read the
   whole portal without an account: the foundation scripts, app.js itself, the icon
   set, the skills register, the key aliases, and the three scripts the application
   loads after sign-in (the editor, the text search, the two page modules). Every
   screen, every action name and the data shapes behind them stood outside the
   sign-in wall, readable by any passer-by or scanning agent. The build no longer
   publishes them (ops/publish.mjs, APP_SCRIPT_FILES; auditOutput refuses them in
   the output) and derives their processed bytes into
   netlify/lib/builtin-appscripts.mjs instead; this function answers their
   addresses from that copy.

   WHY A SCRIPT AND NOT AN ACTION, AND WHY THIS GATE. The editor-copy function's
   reasoning, one tier down: the site's Content-Security-Policy is script-src
   'self' with no unsafe-inline, so the application can only arrive as same-origin
   scripts, and the loaders did not change by one line — the door
   (assets/js/door.js) asks for the nine entry scripts in the order index.html
   used to print them, and the application's own lazy loaders ask for the editor,
   the search and the page modules at theirs. The gate is a live session, full
   stop: these are the member's own tools, not editor material, so there is no
   admin test — and no notice test either, deliberately, because the application
   is what draws the notice screen, so refusing it to somebody who has not yet
   agreed would lock them out of the agreeing. A refusal is a plain 403: to the
   script tag that asked, it is a failed load, which the door already knows how
   to answer (it draws the sign-in screen).

   THE CACHE ANSWER. The answer is private and no-store — the editor-copy
   function's choice, taken here too (reviewed 30 November 2026). The door and
   the lazy loaders append the build stamp as ?v=, and the stamp is hashed over
   these files' bytes as well as the published ones, so a new build is a new
   address; but no-store is what makes the gate hold between builds: a browser
   that kept an immutable copy would go on running the application after the
   session behind it had ended, and would never ask again. Asking every time
   costs a download per load; it is the price of the session meaning anything. */

import crypto from "node:crypto";
import { readSession, readCookie, SESSION_COOKIE } from "../lib/auth.mjs";
import { APP_SCRIPTS } from "../lib/builtin-appscripts.mjs";

export const config = {
  path: [
    "/assets/js/ui/dom.js",
    "/assets/js/ui/components.js",
    "/assets/js/ui/router.js",
    "/assets/js/ui/shell.js",
    "/assets/js/track-index.js",
    "/assets/js/app.js",
    "/assets/js/icons.js",
    "/assets/js/module-skills.js",
    "/assets/js/key-aliases.js",
    "/assets/js/editor.js",
    "/assets/js/edit-search.js",
    "/assets/js/pages/events.js",
    "/assets/js/pages/projects.js",
  ],
};

export default async function handler(req) {
  const body = APP_SCRIPTS[new URL(req.url).pathname.replace(/^\//, "")];
  if (body === undefined) return new Response("Not found.", { status: 404 });
  const session = await readSession(readCookie(req.headers, SESSION_COOKIE));
  if (!session) {
    return new Response("These files are served to a signed-in member.", { status: 403 });
  }
  /* Revalidate, do not re-download (burn hunt round 3, 11 December 2026): no-store sent the
     whole application — app.js alone 2.6 MB, about 700 KB compressed, nine entry scripts and
     the two preloaded page modules about 770 KB — on every signed-in load. The gate is
     unchanged: the session is read on every ask, and only then may a browser holding these
     exact bytes be told so with a 304. An ended session still stops the code at the next
     load, because the ask still happens and now answers 403. */
  const etag = '"' + crypto.createHash("sha256").update(body).digest("hex").slice(0, 32) + '"';
  const headers = {
    "content-type": "text/javascript; charset=utf-8",
    "cache-control": "private, no-cache",
    etag,
  };
  if (req.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
  return new Response(body, { status: 200, headers });
}
