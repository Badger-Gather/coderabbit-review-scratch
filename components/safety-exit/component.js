/* safety-exit — window.KitSafetyExit.
 *
 * The pill (component.html) is a plain link to the configured destination,
 * so it leaves with no JavaScript at all. With JavaScript, this module:
 *
 *   - aims the link at the destination the site's Safety Exit destination
 *     setting carries (data-safety-exit-destination, rendered by the shell
 *     from the setting; the link's href is the same value). A destination
 *     counts only as a complete https address, exactly as written; an
 *     unset, empty, or unusable value falls back to DEFAULT. The
 *     destination is never hard-coded per page — the setting, validated
 *     here, is the only source;
 *   - on a press, or on Shift three times within a second, leaves at once:
 *     opens the destination in a new tab and location.replace()s this
 *     page with it, so Back does not return, and tries to close this tab
 *     (a browser allows that only for a tab a page opened itself — the
 *     replacement is what guarantees the exit);
 *   - stands the page's unsaved-changes guards down for that navigation,
 *     so leaving never asks first;
 *   - keeps the pill reachable over modals: a modal <dialog> makes
 *     everything outside it inert, so while one is open the pill lives
 *     inside the topmost one, and it returns to its original place when
 *     the last modal closes.
 *
 * Nothing about a press is sent anywhere or written down: this module
 * reports nothing — no analytics, no logging, no network, no storage. */
(function () {
  var DEFAULT = "https://www.google.com/";

  /* A set destination counts only as a complete https address, exactly as
     written: no padding, no other scheme, no credentials, nothing that
     needs trimming or repairing. */
  function isDestination(value) {
    if (typeof value !== "string" || value !== value.trim()) return false;
    if (!/^https:\/\//i.test(value)) return false;
    if (/[\s"'<>\\]/.test(value)) return false;
    try {
      var url = new URL(value);
      return url.protocol === "https:" && !!url.hostname && !url.username && !url.password;
    } catch (e) {
      return false;
    }
  }

  function destinationFor(value) {
    return isDestination(value) ? value : DEFAULT;
  }

  var link = document.querySelector("[data-safety-exit]");
  var destination = destinationFor(
    link ? link.getAttribute("data-safety-exit-destination") || link.getAttribute("href") : null
  );
  if (link) link.setAttribute("href", destination);

  /* The guards speak through beforeunload's preventDefault and
     returnValue. Both are ignored while we leave; if we are somehow
     still here a moment later, they are put back as they were. */
  function standDownGuards() {
    var proto = window.Event.prototype;
    var prevent = proto.preventDefault;
    var slot = Object.getOwnPropertyDescriptor(proto, "returnValue");
    proto.preventDefault = function () {
      if (this && this.type === "beforeunload") return;
      return prevent.apply(this, arguments);
    };
    if (slot && slot.set) {
      Object.defineProperty(proto, "returnValue", {
        configurable: true,
        enumerable: slot.enumerable,
        get: slot.get,
        set: function () { /* leaving does not ask */ }
      });
    }
    setTimeout(function () {
      proto.preventDefault = prevent;
      if (slot) Object.defineProperty(proto, "returnValue", slot);
    }, 1500);
  }

  var leaving = false;
  function leave() {
    if (leaving) return;
    leaving = true;
    standDownGuards();
    window.open(destination, "_blank");
    window.location.replace(destination);
    try { window.close(); } catch (e) { /* a tab the page did not open stays open — on the destination */ }
  }

  /* Capture phase on the window — ahead of every handler the page itself
     put on the click — so the exit is the one thing a press on it can
     mean, even with a half-written form on the page. */
  window.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("[data-safety-exit]") : null;
    if (!a) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    leave();
  }, true);

  /* Shift three times within a second, counted in the capture phase.
     Shift, not Escape, on purpose (SPILL's choice, on the GOV.UK
     "Exit this page" pattern): Escape is how menus, pop-ups, and
     dialogs close all over these sites, so counting Escape would throw
     a person out for closing things in quick succession. A bare Shift
     press does nothing else anywhere on the site, and holding Shift
     down is not three presses: auto-repeat events are not counted. */
  var presses = [];
  window.addEventListener("keydown", function (e) {
    if (e.key !== "Shift" || e.repeat) return;
    var now = Date.now();
    presses = presses.filter(function (t) { return now - t < 1000; });
    presses.push(now);
    if (presses.length >= 3) { presses = []; leave(); }
  }, true);

  /* Kept on top of modals: while any modal dialog is open, the pill is
     moved inside the topmost one — the one place a press can always
     land — and it comes back out when the last modal closes. */
  if (link) {
    var homeParent = link.parentNode;
    var homeNext = link.nextSibling;
    var settle = function () {
      var modals = Array.prototype.filter.call(
        document.querySelectorAll("dialog[open]"),
        function (d) { try { return d.matches(":modal"); } catch (e) { return true; } }
      );
      var to = modals.length ? modals[modals.length - 1] : null;
      if (to) {
        if (link.parentNode !== to) to.appendChild(link);
      } else if (homeParent && link.parentNode !== homeParent) {
        if (homeNext && homeNext.parentNode === homeParent) homeParent.insertBefore(link, homeNext);
        else homeParent.appendChild(link);
      }
    };
    if (typeof MutationObserver === "function") {
      new MutationObserver(settle).observe(document.documentElement, {
        subtree: true, childList: true, attributes: true, attributeFilter: ["open"]
      });
    }
    document.addEventListener("close", settle, true);
    settle();
  }

  window.KitSafetyExit = {
    DEFAULT: DEFAULT,
    isDestination: isDestination,
    destinationFor: destinationFor,
    destination: function () { return destination; },
    leave: leave
  };
})();
