/* THE EDITOR'S COPY FILES, SERVED — source-exposure fixes, 15 November 2026.

   These two addresses used to be static files, and anyone who knew them could read every
   built-in string on the site without an account: 1,105 strings in the full wording, 88 of
   them admin-scoped — the admin vocabulary the August 2026 bundle split moved behind the
   function, still published here in full. Their only readers are edit mode and Admin ›
   Search All Text, so the fold no longer publishes them (ops/publish.mjs,
   FUNCTION_SERVED_FILES; auditOutput refuses them in the output) and this function answers
   their addresses instead, from the derived copy in netlify/lib/builtin-copy.mjs.

   WHY A SCRIPT AND NOT AN ACTION. The copy index is not data: it is a script carrying two
   methods of its own (list, onRoute) that decode its packed blob, and the wording file is
   loaded the same way. The site's Content-Security-Policy is script-src 'self' with no
   unsafe-inline, so a payload fetched as JSON could not be run, and re-implementing the
   decoder in the client would put the generator's format in two places. A same-origin
   script served from these addresses is the channel the loaders already use — they did not
   change by one line — and 'self' is exactly what this is.

   THE GATE MIRRORS THE ROUTER'S, for a tier-`admin` action: a live session
   (netlify/lib/auth.mjs, the same readSession the router makes), the current privacy
   notice accepted (the router refuses everybody who has not agreed, at every tier), and a
   director or super admin — session.a, the router's own test for the admin tier. The one
   deliberate difference: the router's grant widening names ACTIONS, and a file is not an
   action, so no grant reaches these two addresses. The surfaces that read them are edit
   mode (super admins) and the admin text search (directors), so nothing a grant exists
   for is lost. A refusal is a plain 403: to the script tag that asked, it is a failed
   load, which both loaders already know how to report. */

import crypto from "node:crypto";
import { readSession, readCookie, SESSION_COOKIE, LEGACY_SESSION_COOKIE } from "../lib/auth.mjs";
import { accepts, currentNoticeVersion } from "../lib/notice.mjs";
import { COPY_INDEX_JS, COPY_TEXT_JS } from "../lib/builtin-copy.mjs";

export const config = { path: ["/assets/js/copy-index.js", "/assets/js/copy-text.js"] };

const FILES = {
  "/assets/js/copy-index.js": COPY_INDEX_JS,
  "/assets/js/copy-text.js": COPY_TEXT_JS,
};

export default async function handler(req) {
  const body = FILES[new URL(req.url).pathname];
  if (body === undefined) return new Response("Not found.", { status: 404 });
  const session = await readSession(readCookie(req.headers, SESSION_COOKIE) || readCookie(req.headers, LEGACY_SESSION_COOKIE));
  if (!session || !session.a) {
    return new Response("These files are served to a signed-in director or super admin.", { status: 403 });
  }
  if (!accepts(session.c, await currentNoticeVersion())) {
    return new Response("Agree to the current privacy notice first.", { status: 403 });
  }
  /* Editor material, per person: no shared cache keeps a copy, and the ?v= stamp the
     loaders already append is what a new build is recognised by. Revalidate rather than
     re-download (burn hunt round 3): the session and notice gates above run on every ask,
     and only a caller who passes them may be told their copy still stands. */
  const etag = '"' + crypto.createHash("sha256").update(body).digest("hex").slice(0, 32) + '"';
  const headers = {
    "content-type": "text/javascript; charset=utf-8",
    "cache-control": "private, no-cache",
    etag,
  };
  if (req.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
  return new Response(body, { status: 200, headers });
}
