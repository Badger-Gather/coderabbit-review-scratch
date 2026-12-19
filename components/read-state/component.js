/* read-state — the one way a surface that reads data says where its
   read stands. Three states, named the same on every kit site:
   "loading", "failed", "loaded" (SPILL's piece, from which this is
   admitted, names the third state "empty" for its list surfaces; the
   kit's loaded state draws the surface's content, and empty content
   is the empty-state component's job).

   - "loading" draws the shared loading line, announced politely.
   - "failed" is its own state, never the empty state and never a
     blank region: the shared line "This could not be loaded." with a
     "Try again" button as an action inside the error itself, so the
     error carries its fix. options.onRetry is what the button runs.
   - "loaded" draws the surface's own content (options.content, a
     string or a node) and adds no words of its own.

   The shared wording is the default on every surface; a site edits
   the words through its content source (the data-edit-key entries in
   component.html) and passes the edited copy as options.text — it
   does not fork the component to change a line. */
(function () {
  var STATES = ["loading", "failed", "loaded"];
  var WORDING = { loading: "Loading…", failed: "This could not be loaded.", retry: "Try again" };

  function setState(region, state, options) {
    if (!region) throw new Error("KitReadState.setState: a region element is required");
    if (STATES.indexOf(state) === -1)
      throw new Error("KitReadState.setState: unknown state \"" + state + "\" (expected one of " + STATES.join(", ") + ")");
    var opts = options || {};
    var text = {};
    for (var k in WORDING) text[k] = (opts.text && opts.text[k]) || WORDING[k];

    region.setAttribute("data-read-state", state);
    region.className = "k-read-state" + (state === "failed" ? " k-read-state--failed" : state === "loaded" ? " k-read-state--loaded" : "");
    region.textContent = "";

    if (state === "loading") {
      region.setAttribute("role", "status");
      region.setAttribute("aria-busy", "true");
      var spinner = document.createElement("span");
      spinner.className = "k-read-state__spinner";
      spinner.setAttribute("aria-hidden", "true");
      var line = document.createElement("p");
      line.setAttribute("data-edit-key", "readstate-loading");
      line.textContent = text.loading;
      region.appendChild(spinner); region.appendChild(line);
    } else if (state === "failed") {
      region.setAttribute("role", "alert");
      region.removeAttribute("aria-busy");
      var failedLine = document.createElement("p");
      failedLine.setAttribute("data-edit-key", "readstate-failed");
      failedLine.textContent = text.failed;
      var retryWrap = document.createElement("p");
      var retry = document.createElement("button");
      retry.type = "button";
      retry.className = "k-btn";
      retry.setAttribute("data-read-state-retry", "");
      retry.setAttribute("data-edit-key", "readstate-retry");
      retry.textContent = text.retry;
      if (opts.onRetry) retry.addEventListener("click", opts.onRetry);
      retryWrap.appendChild(retry);
      region.appendChild(failedLine); region.appendChild(retryWrap);
    } else {
      region.removeAttribute("role");
      region.removeAttribute("aria-busy");
      if (typeof opts.content === "string") {
        var contentLine = document.createElement("p");
        contentLine.textContent = opts.content;
        region.appendChild(contentLine);
      } else if (opts.content) {
        region.appendChild(opts.content);
      }
    }
    return region;
  }

  window.KitReadState = { STATES: STATES, WORDING: WORDING, setState: setState };
})();
