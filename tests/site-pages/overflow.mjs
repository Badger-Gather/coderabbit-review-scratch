// Mechanical overflow check for site pages (see README.md in this folder).
//
// Runs in the page and reports every element that escapes the space it was
// given, in three shapes — the fault classes behind the kit editor demo's
// collapse and the document centre's phone-width pay-link overflow, both
// found by eye on 9 Dec 2026:
//
//   viewport  — an element extends past the left/right edge of the viewport.
//   container — an in-flow element extends past its parent element's box.
//   clipped   — an element clips (overflow hidden/clip) content wider than
//               its own box, so the content is cut off rather than shown.
//
// Each finding names the page's element (tag, id, classes, first words),
// the container where relevant, and the overflow in pixels. Content inside
// a horizontally scrolling ancestor is wide by design and is not reported;
// absolutely/fixed positioned elements answer to the viewport rule only.
// Elements hidden with the visually-hidden pattern (clip-path inset(50%)
// or inset(100%) on the element or an ancestor — e.g. a table's <thead>
// restacked for phone widths) are not rendered for sighted layout and are
// not reported: their scroll geometry is not a spill.

export async function collectOverflow(page) {
  return page.evaluate(() => {
    const TOL = 1; // px of slack for sub-pixel rounding
    const findings = [];
    const seen = new Set();
    const vw = window.innerWidth;

    function name(el) {
      let s = el.tagName.toLowerCase();
      if (el.id) s += `#${el.id}`;
      const cls = (el.getAttribute("class") || "").trim().split(/\s+/).filter(Boolean).slice(0, 3);
      if (cls.length) s += `.${cls.join(".")}`;
      const text = (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40);
      if (text) s += ` "${text}"`;
      return s;
    }
    function report(f) {
      const key = `${f.kind}|${f.element}|${f.side || ""}`;
      if (seen.has(key) || findings.length >= 25) return;
      seen.add(key);
      findings.push(f);
    }
    function inScrollContainer(el) {
      for (let n = el; n && n !== document.body; n = n.parentElement) {
        const ox = getComputedStyle(n).overflowX;
        if (ox === "auto" || ox === "scroll") return true;
      }
      return false;
    }
    function visuallyHidden(el) {
      for (let n = el; n && n !== document.body; n = n.parentElement) {
        const cp = getComputedStyle(n).clipPath;
        if (cp && (cp.startsWith("inset(50%") || cp.startsWith("inset(100%"))) return true;
      }
      return false;
    }

    for (const el of document.querySelectorAll("body *")) {
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      if (visuallyHidden(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;

      if (r.right > vw + TOL) {
        report({ kind: "viewport", element: name(el), side: "right", amount: Math.round((r.right - vw) * 10) / 10 });
      } else if (r.left < -TOL) {
        report({ kind: "viewport", element: name(el), side: "left", amount: Math.round(-r.left * 10) / 10 });
      }

      if ((cs.overflowX === "hidden" || cs.overflowX === "clip") && el.scrollWidth > el.clientWidth + TOL) {
        report({ kind: "clipped", element: name(el), amount: el.scrollWidth - el.clientWidth });
      }

      const parent = el.parentElement;
      if (parent && cs.position !== "absolute" && cs.position !== "fixed" && !inScrollContainer(parent)) {
        const pr = parent.getBoundingClientRect();
        if (pr.width > 0) {
          if (r.right > pr.right + TOL) {
            report({ kind: "container", element: name(el), container: name(parent), side: "right", amount: Math.round((r.right - pr.right) * 10) / 10 });
          } else if (r.left < pr.left - TOL) {
            report({ kind: "container", element: name(el), container: name(parent), side: "left", amount: Math.round((pr.left - r.left) * 10) / 10 });
          }
        }
      }
    }

    const se = document.documentElement;
    if (se.scrollWidth > vw + TOL) {
      report({ kind: "page", element: "<html>", amount: se.scrollWidth - vw });
    }
    return findings;
  });
}

export function formatFindings(findings) {
  return findings
    .map((f) => {
      if (f.kind === "viewport") return `${f.element} extends ${f.amount}px past the ${f.side} edge of the viewport`;
      if (f.kind === "container") return `${f.element} extends ${f.amount}px past the ${f.side} edge of its container ${f.container}`;
      if (f.kind === "clipped") return `${f.element} clips ${f.amount}px of its own content (overflow hidden)`;
      return `the page itself is ${f.amount}px wider than the viewport`;
    })
    .join("\n");
}
