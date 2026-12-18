/* Source masking for the static scans (the assembly cleanup, 4 December 2026): replaces
 * strings, templates, comments and regex literals in a JavaScript source with markers, so
 * a scan can read the code's shape without being fooled by its text. ops/check-button-rows.mjs
 * and ops/check-spacing.mjs each carried a copy, kept in step by hand; they share this one now. */

export function maskSource(src) {
  const strings = [];
  let out = "";
  let i = 0;
  const push = (value) => { strings.push(value); return `\u0001${strings.length - 1}\u0002`; };
  while (i < src.length) {
    const c = src[i], next = src[i + 1];
    if (c === "/" && next === "/") { const end = src.indexOf("\n", i); const stop = end < 0 ? src.length : end; out += " ".repeat(stop - i); i = stop; continue; }
    if (c === "/" && next === "*") { const end = src.indexOf("*/", i + 2); const stop = end < 0 ? src.length : end + 2; out += src.slice(i, stop).replace(/[^\n]/g, " "); i = stop; continue; }
    if (c === "'" || c === '"' || c === "`") {
      let j = i + 1, value = "";
      while (j < src.length) {
        if (src[j] === "\\") { value += src[j + 1] ?? ""; j += 2; continue; }
        if (c === "`" && src[j] === "$" && src[j + 1] === "{") {
          // A template with an expression: keep the static text, mark the expression as a gap.
          let depth = 1; j += 2;
          while (j < src.length && depth) { if (src[j] === "{") depth++; else if (src[j] === "}") depth--; j++; }
          value += " \u0003 ";
          continue;
        }
        if (src[j] === c) break;
        value += src[j]; j++;
      }
      out += push(value);
      i = Math.min(j + 1, src.length);
      continue;
    }
    if (c === "/") {
      // A regex literal, when the previous significant token says one can start here.
      const prev = out.replace(/\s+$/, "").slice(-1);
      const prevWord = (out.replace(/\s+$/, "").match(/([A-Za-z_$][\w$]*)$/) || [])[1] || "";
      if ("(,=:[!&|?{};".includes(prev) || ["return", "typeof", "case", "in", "of"].includes(prevWord)) {
        let j = i + 1, inClass = false;
        while (j < src.length) {
          if (src[j] === "\\") { j += 2; continue; }
          if (src[j] === "[") inClass = true; else if (src[j] === "]") inClass = false;
          else if (src[j] === "/" && !inClass) break;
          else if (src[j] === "\n") break;
          j++;
        }
        if (src[j] === "/") { out += " ".repeat(j - i + 1); i = j + 1; while (i < src.length && /[a-z]/i.test(src[i])) { out += " "; i++; } continue; }
      }
    }
    out += c; i++;
  }
  return { masked: out, strings };
}
