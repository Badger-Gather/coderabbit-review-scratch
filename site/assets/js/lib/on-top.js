/* TOOLS THAT STAY USABLE OVER A POP-UP — the editing pencil (edit-fab.js) and the on-page editor's
 * panel (edit-layer.js).
 *
 * A pop-up opened as a modal dialog (dom.js › openDialog: confirmations, email previews, the testimonial
 * pop-up, both walkthroughs) makes everything outside it inert: it can't be clicked, focused or read.
 * So while one is open, each tool kept here moves inside the topmost one, and back out when it closes.
 * The tools are fixed to the window, so they stay where they were on screen. A dialog marked
 * data-no-tools (the editor's own) is never their home: under it they wait, like everything else.
 *
 * The Safety Exit (lib/safety-exit.js) is the one exception, kept with `everywhere: true`: it moves
 * inside the topmost dialog even when that dialog is data-no-tools, because leaving can never wait
 * for a pop-up to close (the owner, 28 November 2026). It is not one of the editor's tools, and it
 * opens none of their dialogs. */

const kept = new Set();
const keptEverywhere = new Set();   // kept over every modal dialog, a data-no-tools one included
let open = [];   // the open modal dialogs, in the order they opened: the last is on top
let observer = null;

const isModal = (d) => { try { return d.matches(":modal"); } catch { return d.open; } };

function home() {
  for (let i = open.length - 1; i >= 0; i--) if (!open[i].hasAttribute("data-no-tools")) return open[i];
  return document.body;
}

function settle() {
  open = open.filter((d) => d.isConnected && d.open && isModal(d));
  const to = home();
  for (const el of kept) if (el.parentNode !== to) to.appendChild(el);
  const topmost = open.length ? open[open.length - 1] : document.body;
  for (const el of keptEverywhere) if (el.parentNode !== topmost) topmost.appendChild(el);
}

function watch() {
  if (observer) return;
  open = [...document.querySelectorAll("dialog[open]")].filter(isModal);
  // Every opening and closing, however it happens, and a dialog removed with a tool inside it.
  observer = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type !== "attributes" || r.target.localName !== "dialog") continue;
      open = open.filter((d) => d !== r.target);
      if (r.target.open && isModal(r.target)) open.push(r.target);
    }
    settle();
  });
  observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["open"] });
}

/* Keep `el` (already on the page) usable whatever opens over it. With `everywhere`, it stays
 * usable over a data-no-tools dialog too, where an ordinary kept tool waits. */
export function keepOnTop(el, { everywhere = false } = {}) {
  watch();
  el.setAttribute("data-on-top", "");
  (everywhere ? keptEverywhere : kept).add(el);
  (everywhere ? kept : keptEverywhere).delete(el);
  settle();
}

/* Before removing a kept tool: otherwise it is put back. */
export function letGo(el) {
  kept.delete(el);
  keptEverywhere.delete(el);
  el.removeAttribute("data-on-top");
}
