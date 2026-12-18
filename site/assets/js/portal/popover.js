/* The header's small pop-up panels and a page's ⋯ menu (menus.js): one open at a time, Escape closes it and gives the
 * focus back, a click or focus outside closes it. Its own module, moved unchanged out of shell.js (25 October 2026), so
 * menus.js no longer imports shell.js: shell.js → mail-tabs.js → menus.js → shell.js was a cycle, and whichever of
 * them loaded first decided whether shell.js read mail-tabs.js's values before they existed (it broke once the portal
 * stopped importing every area at once: areas.js).
 *
 * Entrance/exit motion (Q-1260, 12 December 2026; house values ruled by Nicholas, 10 December 2026): a panel grows
 * from its trigger — base.css › .is-pop runs scale(.95) → 1 with a fade over 180ms ease-out, with the transform
 * origin set at the trigger below — and leaves toward it over 145ms (.is-pop-leaving), about 20% shorter, before
 * it hides. Under reduced motion (the OS setting or the accessibility panel's own choice) a panel hides at once,
 * exactly as before this motion existed.
 *
 * Choosing an item is not a dismissal (set-21 gate fix): a press that picks one of the panel's own actions
 * closes it at once — close(focus, true) — because the chosen action is the feedback and the panel must be
 * gone behind the press, not still leaving over the page the action redraws. The animated exit belongs to
 * dismissals: the toggle, Escape, an outside press, focus leaving. */

let openPop = null;
const reducedMotion = () =>
  document.documentElement.classList.contains("a11y-reduce-motion") ||
  !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);

export function popover(panel, buttons, { onOpen = null } = {}) {
  panel.hidden = true;
  panel.classList.add("is-pop");
  let opener = null;
  let leaveTimer = null;
  const ctl = {
    panel,
    open(by) {
      if (openPop && openPop !== ctl) openPop.close(false);
      if (leaveTimer) { clearTimeout(leaveTimer); leaveTimer = null; }
      panel.classList.remove("is-pop-leaving");
      opener = by || buttons[0];
      panel.hidden = false;
      /* The origin is the trigger: the point of the panel nearest the opener's centre, so the
       * panel reads as growing out of the button that opened it. Measured after unhiding,
       * because a hidden panel has no box to measure. */
      if (opener && opener.getBoundingClientRect && panel.getBoundingClientRect) {
        const o = opener.getBoundingClientRect();
        const p = panel.getBoundingClientRect();
        if (p.width > 0 && p.height > 0) {
          const x = Math.min(Math.max(o.left + o.width / 2 - p.left, 0), p.width);
          const y = Math.min(Math.max(o.top + o.height / 2 - p.top, 0), p.height);
          panel.style.transformOrigin = `${x}px ${y}px`;
        }
      }
      for (const b of buttons) b.setAttribute("aria-expanded", String(b === opener));
      openPop = ctl;
      if (onOpen) onOpen();
    },
    close(focus, instant = false) {
      if (panel.hidden) return;
      if (leaveTimer) { clearTimeout(leaveTimer); leaveTimer = null; }
      const finish = () => {
        leaveTimer = null;
        panel.classList.remove("is-pop-leaving");
        panel.hidden = true;
        if (focus && opener) opener.focus();
      };
      for (const b of buttons) b.setAttribute("aria-expanded", "false");
      if (openPop === ctl) openPop = null;
      if (instant || reducedMotion()) { finish(); return; }
      panel.classList.add("is-pop-leaving");
      leaveTimer = setTimeout(finish, 150);
    },
    toggle(by) { if (panel.hidden || opener !== by) ctl.open(by); else ctl.close(false); },
    owns: (el) => panel.contains(el) || buttons.some((b) => b.contains(el)),
  };
  for (const b of buttons) {
    b.setAttribute("aria-expanded", "false");
    b.setAttribute("aria-controls", panel.id);
    b.addEventListener("click", () => ctl.toggle(b));
  }
  return ctl;
}
document.addEventListener("click", (e) => { if (openPop && !openPop.owns(e.target)) openPop.close(false); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && openPop) { openPop.close(true); } });
/* Focus that lands around the open panel hasn't left it: Safari (and Firefox on a Mac) never focuses a pressed link or
 * button, but the nearest focusable thing around it, which for a menu on the page is #main (tabindex -1). Closing then
 * hid the menu on the press, before its link could be followed (the owner, 17 October 2026: "I can't actually click on
 * any of these"). Tab never lands there; a click elsewhere still closes it, above. */
document.addEventListener("focusin", (e) => { if (openPop && !openPop.owns(e.target) && !e.target.contains(openPop.panel) && !e.target.closest("dialog")) openPop.close(false); });
export const closePopups = () => { if (openPop) openPop.close(false); };
