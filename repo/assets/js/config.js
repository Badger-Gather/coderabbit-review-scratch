/* Badger Supports Intranet — configuration.
   API_URL: where the backend answers. It is "/api" on the published site — the one Netlify
   function, served from the same origin, which is what lets the session cookie work at all.
   It stays "" HERE on purpose: a blank URL runs the built-in Mock, so the single-file preview
   and the demo accounts keep working with no server. `ops/build_public.mjs` rewrites this
   line when it assembles the published copy, so the two never have to be kept in step by hand.
   If the live site ever says "nothing saves", this is the first thing to look at.
   SHEET_URL: leave blank, and nothing reads it any more. The workbook id moved out of this
   file on 28 July 2026, because the id names the document that holds the roster; the action
   the admin panel used to ask for it with went on 3 September 2026 (MAINT-002) because there
   is no workbook behind this site. The key and gates/portready.mjs's guard on it stay: this
   file ships to every visitor, so a workbook URL pasted in here is still worth refusing. */
/* ================= A1 · THE SHELL IS RESOLVED BEFORE ANY FETCH =================
   5 August 2026. index.html ships `class="signin-only"` on <body>, which hides the header, the
   wordmark, the nav and the sub-nav. That is the honest default and it stays the default. But
   the question it answers — is there a person signed in on this device — was not being asked
   until assets/js/app.js had finished downloading and boot() had run, and on a slow connection
   that is the whole of the wait: a member who WAS signed in watched a page with no site on it,
   not because anything was being decided but because the thing that would do the deciding had
   not arrived. Nothing about it was ever a question for the server; the session is in this
   browser's own storage.

   SO IT IS ASKED HERE. This file is the first <script> in index.html and it is 200 bytes, so
   it is in the browser long before app.js is, and always before the first paint — which cannot
   happen until the stylesheet has landed in any case. app.js re-asks it a moment later against
   the constant this file deliberately does not carry, and that answer wins.

   IT CAN ONLY EVER TAKE THE CLASS OFF FOR A REAL, STORED SESSION. No session, unreadable
   storage, a session with no `user` on it, a thrown exception — every one of those falls
   through and leaves `signin-only` exactly where it is. A signed-out visitor is therefore
   never one frame away from the members' nav, which is the 2 August decision and the one thing
   an optimistic first paint would break. Absence of a signal is signed out, never "probably
   signed in", and a device holding only a remember TOKEN is not a session: only the server can
   turn that token into one.

   IT DOES NOT CARRY A COPY OF THE NOTICE VERSION, deliberately — a copied constant is the
   thing that drifts. The server puts `noticeVersion` on every session it issues, so a session
   is compared against its OWN copy; a session that does not name one is treated as outstanding
   and keeps the chrome hidden. That is the safe direction, and it leaves the one authoritative
   comparison where it already is, in app.js's noticeOutstanding().

   IT PAINTS CHROME AND GRANTS NOTHING. The server still authorises every read, route() still
   decides the page, and the notice gate still refuses. */
window.BSI_SHELL = (function () {
  try {
    var raw = sessionStorage.getItem("bsi_session") || localStorage.getItem("bsi_session");
    if (!raw) return "out";
    var s = JSON.parse(raw);
    if (!s || !s.user) return "out";
    var v = s.user.noticeVersion;
    if (!v || String(s.user.acceptedVersion || "") !== String(v)) return "notice";
    return "in";
  } catch (e) { return "out"; }
})();
/* THE NAV GOES UP WHOLE OR NOT AT ALL. The row's full composition — Admin present or absent,
   Search present or absent — is replayed from the record app.js wrote the last time route()
   drew this device's shell (see rememberShell()). Painting seven items now and adding two more
   when app.js lands wraps the row onto a second line and pushes the whole page down: measured
   at 0.1409 cumulative layout shift before the early paint and 0.2187 after it, with the
   browser naming #site-nav. Drawing the finished row once costs nothing and moves nothing.

   NOTHING HERE DECIDES WHO IS AN ADMIN. It copies two booleans that were decided once, in
   route(), by the code that owns that question — so there is no predicate here to drift from
   that one. No record, a record of the wrong shape, unreadable storage: nothing is revealed
   and index.html's `hide` stands. A person this site has never drawn an Admin link for cannot
   be shown one for a single frame, because there is nothing here that could invent it.

   A STALE RECORD IS CORRECTED, NOT TRUSTED. If somebody's tier changed since their last visit,
   route() takes the item back off on the pass that draws the page — once, in place, no reload
   — and rememberShell() writes the new answer for next time. The server was never asking this
   file's permission for anything. */
/* WAVE F, 11 August 2026 — THE REPLAY IS DELETED. This block used to read
   localStorage.bsi_shell and put `shell-admin` / `shell-search` on <body>, which un-hid the
   Admin link from a CACHED ANSWER before any tier had been read; route() then took it off. A
   director who had been demoted saw the Admin link once, on every load, until the server
   answered. That is flash 2, and the two rules it drove went out of intranet.css in this same
   edit so the class cannot come back by accident.
   WHAT REPLACES IT IS NOT ANOTHER CLASS. assets/js/ui/shell.js reads window.BSI_SHELL above —
   still published from here, still synchronously, still with no `defer`, because A3 measured
   what deferring this file costs (one painted frame at 3,146 ms with no shell, CLS 0.1409 ->
   0.1657) — and paints the finished header on the first frame. An item whose permission is not
   yet known reserves ITS WIDTH and shows nothing: `bsi_shell_hint` is a WIDTH MAP, {navKey: px},
   written by the shell after it has measured a real link. It is not a permissions record and
   nothing may be migrated into it from `bsi_shell`.
   `signin-only` is not removed here either, because index.html no longer ships it: #view's width
   is not a property of the session. */

window.CONFIG = {
  ORG_NAME: "Badger Supports",          /* single editable variable — UW mark caution */
  DOMAIN: "home.badgersupports.org",
  API_URL: "",
  /* Q21 · A176. The module JSON used to be fetched with `?v=<the current millisecond>`, which
     is a different URL every single time, so the CDN could never serve any of it twice — about
     339 KB re-downloaded on every page load, for files that change when somebody deploys.
     `ops/build_public.mjs` stamps this with the build's own time, so the address is stable
     between deploys and changes exactly when the content does. Blank here on purpose: the
     preview and the local rig want the old behaviour while somebody is editing. */
  BUILD_STAMP: "",
  SHEET_URL: "",                        /* see above — nothing reads it; the guard stays */
  /* GEO_API stood here until 13 November 2026: the ipapi.co address the browser asked
     for its region at sign-in. C-15 removed the call, so the address is gone too - the
     browser no longer asks anybody where it is. */
};

/* ================= THE BOOT WATCHDOG — 4 December 2026 =================
   The static wait block in index.html (#boot-wait) is replaced by the first real paint: the
   door writes the sign-in screen into the same outlet, and the application writes every
   screen after it, so a healthy boot removes the block within a second or two. If ten
   seconds pass and the block is still standing, the boot has failed in a way nothing
   downstream can report — the application's own crash card rides in the bundle that did
   not arrive — so the wait line is swapped for the longer-wait line the block already
   carries, with its Reload button wired. It lives HERE, in the first file the page loads
   and the one file that is never deferred and never held behind a session, for the same
   reason the shell state above is published here: a watchdog that arrives with the thing it
   watches for is no watchdog. It decides nothing and grants nothing; it only changes what
   a person is looking at while they wait. */
(function () {
  setTimeout(function () {
    var slow = document.getElementById("boot-slow");
    if (!slow) return;                    /* the block is gone: a real paint already landed */
    var first = document.getElementById("boot-onemoment");
    if (first) first.hidden = true;
    slow.hidden = false;
    var btn = document.getElementById("boot-reload");
    if (btn) btn.addEventListener("click", function () { window.location.reload(); });
  }, 10000);
})();
