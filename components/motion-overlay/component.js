/* motion-overlay — window.KitMotion: the small vanilla helper behind the
   menu/popover/dialog entrance+exit primitive. Plain JS, no dependency.

   KitMotion.open(surface, trigger)   — show + enter from the trigger
   KitMotion.close(surface)           — exit toward the trigger, then hide
   KitMotion.toggle(surface, trigger)
   KitMotion.setOrigin(surface, trigger)
   KitMotion.switchTheme(applyFn)     — instant theme switch (see tokens.css)

   Declarative wiring: a trigger carries data-motion-toggle="<id>" (or
   data-motion-open="<id>"); a closer inside the surface carries
   data-motion-close. aria-expanded on the trigger stays in step.
   One Escape closes only the topmost surface: with a modal <dialog>
   open, Escape closes the dialog and nothing underneath it; otherwise
   it closes the most recently opened non-dialog surface. A native
   <dialog> keeps its own Escape and stacking behaviour — closing it
   through this helper animates the exit first, then calls close().

   Transform-origin carries Connect's proven setOrigin() behaviour
   (audit §2, Connect rule 11): the origin is the opener's centre,
   expressed in the surface's own coordinates. */
(function () {
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  var openStack = []; /* non-dialog surfaces, most recent last */
  var triggers = new WeakMap();
  /* Per-surface transition bookkeeping. Every open/close bumps the
     generation and cancels the previous transition's timer and
     listener, so a surface reopened mid-exit can never be hidden by
     the close it interrupted (the fast double-toggle race). */
  var pending = new WeakMap();
  var generations = new WeakMap(); /* never reset, so a stale close
     can never match a later transition's generation by reuse */

  function isDialog(el) { return el.tagName === "DIALOG"; }
  function durationMs(el, prop) {
    var v = getComputedStyle(el).getPropertyValue(prop).trim();
    var n = parseFloat(v);
    if (isNaN(n)) return 0;
    return /s$/.test(v) && !/ms$/.test(v) ? n * 1000 : n;
  }
  function exitMs(el) {
    /* The per-surface override the CSS advertises wins; the variant
       token is only the fallback when no override resolves. */
    var override = durationMs(el, "--_motion-out");
    if (override > 0) return override;
    return durationMs(el, el.classList.contains("k-motion-pop--menu")
      ? "--motion-dropdown-exit" : "--motion-exit");
  }

  function cancelPending(el) {
    var p = pending.get(el);
    if (!p) return;
    if (p.timer) clearTimeout(p.timer);
    if (p.onEnd) el.removeEventListener("animationend", p.onEnd);
    pending.delete(el);
  }
  function nextGen(el) {
    cancelPending(el);
    var gen = (generations.get(el) || 0) + 1;
    generations.set(el, gen);
    pending.set(el, { gen: gen, timer: null, onEnd: null });
    return gen;
  }
  function isCurrent(el, gen) {
    return generations.get(el) === gen;
  }

  /* Connect's setOrigin(): origin at the opener's centre. The surface
     must be laid out (not hidden) for its rect to mean anything. The
     measurement is of the UNSCALED box: mid-exit the rect is the
     scaled one, so the current scale (and translation) is divided
     back out — a reopen mid-exit computes the same origin as a fresh
     open. Rotation is not part of this primitive; if a site adds it,
     the plain rect is the fallback. */
  function setOrigin(el, trigger) {
    if (!trigger) return;
    var t = trigger.getBoundingClientRect();
    var r = el.getBoundingClientRect();
    var left = r.left, top = r.top;
    var cs = getComputedStyle(el);
    var m = /^matrix\(([^)]+)\)$/.exec(cs.transform || "");
    if (m) {
      var v = m[1].split(",").map(parseFloat);
      if (v[1] === 0 && v[2] === 0) {
        var o = cs.transformOrigin.split(/\s+/).map(parseFloat);
        left -= o[0] * (1 - v[0]) + v[4];
        top -= o[1] * (1 - v[3]) + v[5];
      }
    }
    var x = t.left + t.width / 2 - left;
    var y = t.top + t.height / 2 - top;
    el.style.transformOrigin = x + "px " + y + "px";
  }

  function syncTrigger(el, expanded) {
    var trigger = triggers.get(el);
    if (trigger && trigger.hasAttribute("aria-expanded")) {
      trigger.setAttribute("aria-expanded", expanded ? "true" : "false");
    }
  }

  function open(el, trigger) {
    if (!el) return;
    var gen = nextGen(el); /* cancels any pending close outright */
    if (trigger) triggers.set(el, trigger);
    el.classList.add("k-motion-pop");
    if (isDialog(el)) {
      if (!el.open && typeof el.showModal === "function") el.showModal();
    } else {
      el.hidden = false;
      if (openStack.indexOf(el) === -1) openStack.push(el);
    }
    /* Clear the exiting state before measuring, so the origin is
       taken from the unscaled box even on a mid-exit reopen. */
    el.removeAttribute("data-motion-state");
    void el.offsetWidth;
    setOrigin(el, trigger || triggers.get(el));
    syncTrigger(el, true);
    if (reduced.matches) return;
    /* Restart the entrance cleanly if re-opened mid-exit. */
    el.setAttribute("data-motion-state", "entering");
    var onEnd = function (e) {
      if (e.target !== el || e.animationName !== "k-motion-in") return;
      if (!isCurrent(el, gen)) return;
      cancelPending(el);
      if (el.getAttribute("data-motion-state") === "entering") {
        el.removeAttribute("data-motion-state");
      }
    };
    pending.get(el).onEnd = onEnd;
    el.addEventListener("animationend", onEnd);
  }

  function finishClose(el) {
    cancelPending(el);
    el.removeAttribute("data-motion-state");
    if (isDialog(el)) { if (el.open) el.close(); }
    else {
      el.hidden = true;
      var i = openStack.indexOf(el);
      if (i !== -1) openStack.splice(i, 1);
    }
    syncTrigger(el, false);
    var trigger = triggers.get(el);
    if (trigger && document.activeElement === document.body) trigger.focus();
  }

  function close(el) {
    if (!el) return;
    var visible = isDialog(el) ? el.open : !el.hidden;
    if (!visible) return;
    if (el.getAttribute("data-motion-state") === "exiting") return;
    var gen = nextGen(el);
    if (reduced.matches || exitMs(el) === 0) { finishClose(el); return; }
    /* The surface stays visible and in place for the whole exit, so a
       replacement opening now overlaps it — no blank beat. */
    el.setAttribute("data-motion-state", "exiting");
    var settled = false;
    function done() {
      /* Only the close that is still current, on a surface still
         exiting, may hide it — a reopen supersedes this close. */
      if (settled || !isCurrent(el, gen)) return;
      if (el.getAttribute("data-motion-state") !== "exiting") return;
      settled = true;
      finishClose(el);
    }
    var onEnd = function (e) {
      if (e.target !== el || e.animationName !== "k-motion-out") return;
      done();
    };
    var p = pending.get(el);
    p.onEnd = onEnd;
    el.addEventListener("animationend", onEnd);
    /* Backstop: a hidden tab or interrupted animation must never leave
       the surface stuck half-exited. */
    p.timer = setTimeout(done, exitMs(el) + 80);
  }

  function toggle(el, trigger) {
    var visible = isDialog(el) ? el.open : !el.hidden;
    if (visible && el.getAttribute("data-motion-state") !== "exiting") close(el);
    else open(el, trigger);
  }

  /* Instant theme switch: suppress transitions for the switch only.
     The class is removed on the next frame after a forced reflow, so
     reduced-motion and focus transitions are never permanently killed
     — including when apply() throws: the restore is in a finally, and
     a timeout backstop covers a hidden tab where rAF never fires. */
  var themeGen = 0;
  function switchTheme(apply) {
    var root = document.documentElement;
    var gen = ++themeGen;
    root.classList.add("k-theme-switching");
    try {
      apply();
    } finally {
      void root.offsetWidth;
      var restore = function () {
        if (gen === themeGen) root.classList.remove("k-theme-switching");
      };
      requestAnimationFrame(function () { requestAnimationFrame(restore); });
      setTimeout(restore, 100);
    }
  }

  document.querySelectorAll("[data-motion-toggle], [data-motion-open]").forEach(function (btn) {
    var id = btn.getAttribute("data-motion-toggle") || btn.getAttribute("data-motion-open");
    var el = document.getElementById(id);
    if (!el) return;
    btn.addEventListener("click", function () {
      if (btn.hasAttribute("data-motion-toggle")) toggle(el, btn);
      else open(el, btn);
    });
  });
  document.querySelectorAll("[data-motion-close]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var el = btn.closest(".k-motion-pop, dialog");
      if (el) close(el);
    });
  });
  /* A dialog carrying the primitive exits toward its trigger on Escape
     too: intercept the native cancel, animate, then close for real.
     Stacking and focus containment stay the browser's. */
  document.querySelectorAll("dialog.k-motion-pop").forEach(function (d) {
    d.addEventListener("cancel", function (e) { e.preventDefault(); close(d); });
  });
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape" || !openStack.length) return;
    /* One Escape, one surface: while a modal dialog is open it is the
       topmost surface and owns Escape (its cancel handler above, or
       the browser's own close) — the menu underneath stays open. */
    var modalOpen = Array.prototype.some.call(
      document.querySelectorAll("dialog[open]"),
      function (d) { return d.matches(":modal"); });
    if (modalOpen) return;
    close(openStack[openStack.length - 1]);
  });

  window.KitMotion = {
    open: open, close: close, toggle: toggle,
    setOrigin: setOrigin, switchTheme: switchTheme
  };
})();
