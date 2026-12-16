/* Each visit rechecks the signed-in account through the existing per-file reader.
   The URL carries identifiers only. Private bytes live in this tab, never a public file URL. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  /* The page's wording (assets/js/page-text.js, loaded before this script): a wording
     saved in the copy editor wins; the words at each call site are the built-ins it
     falls back to — the same words this page has always printed, moved into the copy
     system by the editability fix of 3 December 2026, never rewritten. The fallback
     here is the same rule with no store behind it, so the page still paints its own
     words if that script ever fails to load. */
  var edt = window.edt || function (key, text) { return text == null ? "" : String(text); };
  var textReady = window.PAGE_TEXT && window.PAGE_TEXT.ready || Promise.resolve();
  function stampShell() {
    document.title = edt("formfile:doc-title", "Form Attachment · Badger Supports Connect");
    var openLink = document.querySelector('a[href="/"]');
    if (openLink) openLink.textContent = edt("formfile:open-connect", "Open Connect");
    $("form-file-retry").textContent = edt("formfile:try-again", "Try Again");
    $("form-file-download").textContent = edt("formfile:download", "Download PDF");
  }
  stampShell();
  var query = new URLSearchParams(location.search), ref = query.get("ref") || "", fileId = query.get("file") || "";
  /* A test account's answer carries &test=1 from Website Forms: the reader turned test answers on
     there, and the per-file reader asks for the same reading here. */
  var includeTest = query.get("test") === "1";
  var blobURL = "", navigating = false, pending = false, controller = null;
  function clear() { if (blobURL) { URL.revokeObjectURL(blobURL); blobURL = ""; } }
  function show(title, message, retry) {
    $("form-file-title").textContent = title;
    $("form-file-status").textContent = message;
    $("form-file-retry").hidden = !retry;
  }
  async function open() {
    if (pending) return;
    pending = true; clear(); $("form-file-download").hidden = true;
    show(edt("formfile:opening", "Opening Attachment"), edt("formfile:checking", "Checking your access through Connect…"), false);
    controller = new AbortController();
    try {
      var response = await fetch("/api", { method: "POST", credentials: "same-origin", cache: "no-store", signal: controller.signal,
        headers: { "content-type": "text/plain;charset=UTF-8" }, body: JSON.stringify({ action: "adminPublicFile", ref: ref, fileId: fileId, includeTest: includeTest }) });
      var r = await response.json();
      if (!r || !r.ok) {
        show(r && r.auth ? edt("formfile:signin-head", "Sign In to View This Attachment") : edt("formfile:unable-head", "Unable to Open Attachment"),
          r && r.auth ? edt("formfile:signin-text", "Open Connect and sign in, then return here and try again.") : (r && r.error || edt("formfile:unable-text", "Your account may not have access, or the file may still be arriving. Open the record in Connect and try again.")), true);
        return;
      }
      if (r.type !== "application/pdf" || !Number.isInteger(r.bytes) || r.bytes < 5 || r.bytes > 3 * 1024 * 1024 || typeof r.data !== "string" || r.data.length > 4 * 1024 * 1024 + 8) throw new Error("file-shape");
      var binary = atob(r.data);
      if (binary.length !== r.bytes || binary.slice(0, 5) !== "%PDF-") throw new Error("file-shape");
      var bytes = new Uint8Array(binary.length);
      for (var i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
      blobURL = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
      var link = $("form-file-download"); link.href = blobURL;
      link.download = String(r.name || "attachment.pdf").replace(/[\\/:*?"<>|]+/g, "-"); link.hidden = false;
      show(edt("formfile:pdf-head", "Opening PDF"), edt("formfile:pdf-text", "Your browser will display the PDF. You can also download it here."), false);
      /* Native PDF navigation avoids an embedded frame and uses the browser's own PDF controls.
         Keep the URL valid across this navigation; the browser releases the source document's
         object URLs when the native PDF/tab is closed. Errors/retries revoke explicitly. */
      navigating = true;
      location.replace(blobURL);
    } catch (error) {
      navigating = false; clear();
      if (error.name !== "AbortError") show(edt("formfile:unable-head", "Unable to Open Attachment"), edt("formfile:load-failed", "Connect could not load a complete PDF. Check your connection and try again."), true);
    } finally { pending = false; }
  }
  window.addEventListener("pagehide", function () { if (controller) controller.abort(); if (!navigating) clear(); });
  $("form-file-retry").addEventListener("click", open);
  textReady.then(function () {
    stampShell();
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(ref) || !/^[A-Za-z0-9_-]{32}$/.test(fileId) || query.getAll("ref").length !== 1 || query.getAll("file").length !== 1) {
      show(edt("formfile:incomplete-head", "Incomplete Attachment Link"), edt("formfile:incomplete-text", "Open the form record in Connect and choose its attachment again."), false); return;
    }
    open();
  });
})();
