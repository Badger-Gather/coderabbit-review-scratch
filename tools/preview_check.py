#!/usr/bin/env python3
"""
preview_check.py — mechanical checks for a design preview against production
CSS/JS, so a rework-causing mismatch is caught before Nicholas approves the
design, not after someone starts porting it.

Usage:
    python3 tools/preview_check.py <preview.html> [--repo repo]

No third-party dependencies (stdlib only). Always exits 0 — this is a report,
not a gate; read the output. The last two lines of stdout are always a count
line ("N findings" / "no findings") followed by a verdict line.

WHAT IT LOOKS FOR, and why each one is here:

  1. REDEFINED TOKEN (P0)   — a custom property the preview declares under a
     name that already exists in a repo :root block, with a different value.
     This is the --ok bug: two previews built weeks apart each declared --ok
     at a different hex because neither checked tokens.css first. Whichever
     one is approved silently repaints on port.
  2. UNDECLARED PROPERTY (P0) — a var(--x) read where --x is declared nowhere
     — not in this file, not in any repo stylesheet. This is the --acc-t bug:
     the property resolves to nothing, which is exactly what made the
     training step-dot rail invisible inside a dialog (tokens.css's own
     account of that incident says so).
  3. DUPLICATE ID / UN-NAMESPACED ID — an id used twice, or an id under 3
     characters or without a hyphen. Ids are the join key the edit layer and
     app.js use to find an element again; a collision or a bare id like "ok"
     is a landmine for whichever screen gets merged next to it.
  4. EDIT KEY COLLISION — a data-edit/data-cms key that already belongs to a
     different screen in production, or that doesn't fit screen:section:field.
     The copy index is one flat namespace across the whole site; reusing a
     key silently aliases this preview's copy onto whatever already owns it.
  5. BLOCK PAIRING — a data-block with no data-block-list ancestor, or a
     data-block-list with no data-block child. The edit layer refuses to save
     a reorder in that state, and it refuses at edit time, not build time.
  6. HARDCODED COLOUR — a hex literal whose value matches a tokens.css token,
     used instead of that token's var(). Works today, drifts the next time
     the token is retuned, because this spot never hears about it.
  7. HARNESS LEAK — a pk- class used past the PK:CONTENT-BOUNDARY comment, or
     any inline style="" attribute anywhere. The former means the strip step
     at port time would leave scaffolding behind; the latter is untracked
     styling the edit layer and this checker both lose visibility into.

Each check below is conservative on purpose: a miss is cheaper than a false
alarm that teaches people to stop reading the output. Above each check is a
comment on exactly what change makes it fire, and why that change is a real
defect and not a legitimate authoring choice.
"""
import argparse
import os
import re
import sys
from collections import Counter
from html.parser import HTMLParser

VOID_ELEMENTS = {
    "area", "base", "br", "col", "embed", "hr", "img", "input",
    "link", "meta", "param", "source", "track", "wbr",
}

BOUNDARY_MARKER = "PK:CONTENT-BOUNDARY"

HEX_RE = re.compile(r"#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})\b")
VAR_OPEN_RE = re.compile(r"var\(")
VAR_NAME_RE = re.compile(r"\s*(--[a-zA-Z0-9_-]+)")
# The trailing ";" is optional in real CSS for the last declaration in a
# block (".x{--red:#000}" is valid) — the lookahead alternative catches that
# case; without it a single-declaration rule with no closing semicolon was
# silently invisible to every check built on this regex.
DECL_RE = re.compile(r"(--[a-zA-Z0-9_-]+)\s*:\s*([^;{}]+?)\s*(?:;|(?=\}))")
ROOT_BLOCK_RE = re.compile(r":root\s*\{([^}]*)\}", re.S)
EDIT_SHAPE_RE = re.compile(r"^[a-zA-Z][a-zA-Z0-9]*(:[a-zA-Z0-9_-]+)+$")


def find_var_reads(text):
    """Every var(--x ...) read in text, with correctly paren-balanced exact
    text — a plain regex on "var(...)" breaks on a nested fallback like
    var(--tint-col, var(--red)), stopping at the FIRST ")" and reporting a
    truncated, unbalanced string. Returns (name, exact_text, start_pos)."""
    out = []
    for m in VAR_OPEN_RE.finditer(text):
        start = m.start()
        i = m.end()
        depth = 1
        while i < len(text) and depth > 0:
            if text[i] == "(":
                depth += 1
            elif text[i] == ")":
                depth -= 1
            i += 1
        exact = text[start:i]
        nm = VAR_NAME_RE.match(exact[len("var("):])
        if nm:
            out.append((nm.group(1), exact, start))
    return out


# ---------------------------------------------------------------------------
# Small text helpers shared by every check
# ---------------------------------------------------------------------------

def strip_css_comments(text):
    """Blank out /* ... */ in CSS text, keeping newlines so line numbers of
    everything after the comment stay correct. Needed because tokens.css
    documents past incidents in prose that mentions real property syntax
    (e.g. "--acc-ink: var(--acc)" appears inside a comment) — without this,
    a naive declaration regex would "discover" a fake declaration."""
    out = []
    i, n = 0, len(text)
    while i < n:
        if text[i:i + 2] == "/*":
            j = text.find("*/", i + 2)
            j = n if j == -1 else j + 2
            out.append("".join(c if c == "\n" else " " for c in text[i:j]))
            i = j
        else:
            out.append(text[i])
            i += 1
    return "".join(out)


def norm_val(v):
    return re.sub(r"\s+", " ", v.strip()).lower()


def normalize_hex(h):
    """#abc -> #AABBCC; #ABCDEF -> #ABCDEF (upper). Returns None for anything
    that is not a bare hex literal (e.g. leaves rgba()/clamp() composites
    alone — those are not "a hex literal", so check 6 does not touch them)."""
    h = h.strip()
    m = re.match(r"^#([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$", h)
    if not m:
        return None
    digits = m.group(1)
    if len(digits) in (3, 4):
        digits = "".join(c * 2 for c in digits)
    return "#" + digits.upper()


def extract_root_declarations(clean_css_text):
    """name -> [values...] for every declaration inside any :root{} block in
    already-comment-stripped CSS text. Deliberately catches every :root
    block in a file (intranet.css has four), not just the first."""
    out = {}
    for rm in ROOT_BLOCK_RE.finditer(clean_css_text):
        for m in DECL_RE.finditer(rm.group(1)):
            out.setdefault(m.group(1), []).append(m.group(2).strip())
    return out


# ---------------------------------------------------------------------------
# Repo-side data: what production already declares
# ---------------------------------------------------------------------------

def load_repo_css_files(repo_dir):
    css_dir = os.path.join(repo_dir, "assets", "css")
    files = []
    if os.path.isdir(css_dir):
        for fn in sorted(os.listdir(css_dir)):
            if fn.endswith(".css"):
                path = os.path.join(css_dir, fn)
                try:
                    raw = open(path, encoding="utf-8", errors="replace").read()
                except OSError:
                    continue
                files.append((fn, strip_css_comments(raw)))
    return files


def load_repo_root_all(repo_dir):
    """name -> [(value, filename), ...] from every :root block in every repo
    CSS file, tokens.css included (its whole body is one :root block, so it
    needs no special case). This is check 1's "or any repo CSS :root block"."""
    combined = {}
    for fn, clean in load_repo_css_files(repo_dir):
        for name, vals in extract_root_declarations(clean).items():
            for v in vals:
                combined.setdefault(name, []).append((v, fn))
    return combined


def load_all_repo_declared_names(repo_dir):
    """Every custom property declared ANYWHERE in repo CSS — :root or a
    component's own base rule (tokens.css's stated model: "declared at
    :root ... or on the component's own base rule"). This is check 2's
    broader net: --acc is fine (declared at :root AND on .own-* rules);
    --acc-t is not declared anywhere, at any specificity."""
    names = set()
    for _fn, clean in load_repo_css_files(repo_dir):
        for m in DECL_RE.finditer(clean):
            names.add(m.group(1))
    return names


def load_tokens_hex_reverse(repo_dir):
    """normalized hex value -> [token names], from tokens.css only (check 6
    is specifically "a token's value in tokens.css", not the wider repo)."""
    path = os.path.join(repo_dir, "assets", "css", "tokens.css")
    rev = {}
    if os.path.isfile(path):
        raw = open(path, encoding="utf-8", errors="replace").read()
        clean = strip_css_comments(raw)
        for name, vals in extract_root_declarations(clean).items():
            for v in vals:
                nh = normalize_hex(v)
                if nh:
                    rev.setdefault(nh, [])
                    if name not in rev[nh]:
                        rev[nh].append(name)
    return rev


def load_existing_edit_keys(repo_dir):
    """Literal data-edit/data-cms keys already in production, read from the
    call sites in repo/assets/js/ (ed/edt/edb/edf/edbh/... and literal
    data-edit="..." attributes app.js writes directly). copy-index.js is
    generated at fold time and packed into a custom line-delimited blob keyed
    by short binary-ish prefixes, not JSON — decoding it byte-for-byte is out
    of scope for a dependency-free checker and would be re-deriving what the
    call sites already say directly. Dynamic keys built by string
    concatenation (e.g. 'help:' + esc(x.id) + ':h') are not literal strings
    and are skipped — they cannot exactly equal a preview's literal key
    anyway, so skipping them costs no real detections, only avoids guessing."""
    js_dir = os.path.join(repo_dir, "assets", "js")
    keys = set()
    call_re = re.compile(r'\bed[a-zA-Z]*\(\s*["\']([a-zA-Z][\w:-]*:[\w:-]+)["\']')
    attr_re = re.compile(r'data-(?:edit|cms)="([a-zA-Z][\w:-]*:[\w:-]+)"')
    if os.path.isdir(js_dir):
        for root, _dirs, files in os.walk(js_dir):
            for fn in files:
                if not fn.endswith(".js") or fn in ("copy-index.js", "copy-text.js"):
                    continue
                try:
                    text = open(os.path.join(root, fn), encoding="utf-8", errors="replace").read()
                except OSError:
                    continue
                keys.update(call_re.findall(text))
                keys.update(attr_re.findall(text))
    return keys


# ---------------------------------------------------------------------------
# Preview-side parsing
# ---------------------------------------------------------------------------

class PreviewParser(HTMLParser):
    """Single pass over the (HTML-comment-stripped) preview file. Builds the
    id list, data-edit/data-cms list, data-block pairing, inline-style and
    pk- leak facts, and the raw text of every <style> element with accurate
    per-chunk starting line numbers (courtesy of HTMLParser.getpos())."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.ids = []                 # (id, line)
        self.data_edit = []           # (key, line, tag)
        self.style_chunks = []        # (start_line, text)
        self.style_attrs = []         # (line, value)
        self.inline_style_elems = []  # (line, tag)
        self.pk_leaks = []            # (line, tag, class)
        self.unpaired_block = []      # (line, data-block value)
        self.empty_dbl = []           # (line, data-block-list value)
        self.past_boundary = False
        self._stack = []
        self._in_style = False
        self._style_start = None
        self._style_buf = []

    def _open(self, tag, attrs, self_closing):
        line = self.getpos()[0]
        d = dict(attrs)

        if d.get("id"):
            self.ids.append((d["id"], line))

        for key_attr in ("data-edit", "data-cms"):
            if d.get(key_attr):
                self.data_edit.append((d[key_attr], line, tag))

        style_val = d.get("style")
        if style_val is not None and style_val.strip() != "":
            self.inline_style_elems.append((line, tag))
            self.style_attrs.append((line, style_val))

        if self.past_boundary:
            for c in (d.get("class") or "").split():
                if c.startswith("pk-"):
                    self.pk_leaks.append((line, tag, c))

        has_dbl = "data-block-list" in d
        if d.get("data-block"):
            found = False
            for frame in reversed(self._stack):
                if frame["has_dbl"]:
                    frame["satisfied"] = True
                    found = True
                    break
            if not found:
                self.unpaired_block.append((line, d["data-block"]))

        if tag == "style":
            self._in_style = True
            self._style_start = line
            self._style_buf = []

        frame = {"tag": tag, "line": line, "has_dbl": has_dbl,
                 "satisfied": False, "dbl_val": d.get("data-block-list")}
        if self_closing or tag in VOID_ELEMENTS:
            if frame["has_dbl"] and not frame["satisfied"]:
                self.empty_dbl.append((line, frame["dbl_val"]))
        else:
            self._stack.append(frame)

    def handle_starttag(self, tag, attrs):
        self._open(tag, attrs, self_closing=False)

    def handle_startendtag(self, tag, attrs):
        self._open(tag, attrs, self_closing=True)

    def handle_endtag(self, tag):
        if tag == "style" and self._in_style:
            self.style_chunks.append((self._style_start, "".join(self._style_buf)))
            self._in_style = False
        for i in range(len(self._stack) - 1, -1, -1):
            if self._stack[i]["tag"] == tag:
                closed = self._stack[i:]
                del self._stack[i:]
                for frame in closed:
                    if frame["has_dbl"] and not frame["satisfied"]:
                        self.empty_dbl.append((frame["line"], frame["dbl_val"]))
                break

    def handle_data(self, data):
        if self._in_style:
            self._style_buf.append(data)

    def handle_comment(self, data):
        if BOUNDARY_MARKER in data:
            self.past_boundary = True

    def close_open_frames(self):
        for frame in self._stack:
            if frame["has_dbl"] and not frame["satisfied"]:
                self.empty_dbl.append((frame["line"], frame["dbl_val"]))
        self._stack = []


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main():
    ap = argparse.ArgumentParser(description="Check a design preview against production CSS/JS.")
    ap.add_argument("preview", help="path to the preview .html file")
    ap.add_argument("--repo", default="repo", help="path to the repo/ directory (default: repo)")
    args = ap.parse_args()

    try:
        raw_text = open(args.preview, encoding="utf-8", errors="replace").read()
    except OSError as e:
        print(f"could not read {args.preview}: {e}")
        print("0 findings")
        print("VERDICT: COULD NOT RUN — fix the path and try again.")
        sys.exit(0)

    # Feed the ORIGINAL text (comments intact) to the HTML parser, so the
    # boundary comment and every other real HTML comment parse as comments
    # rather than as content — the only checks that read GROUNDING-block
    # prose are the CSS ones (var()/hex/declaration), and those only ever
    # look inside <style> tags and style="" attributes, which the GROUNDING
    # block (an HTML comment near the top of <head>) can never be part of.
    parser = PreviewParser()
    parser.feed(raw_text)
    parser.close()
    parser.close_open_frames()

    root_all = load_repo_root_all(args.repo)
    all_repo_names = load_all_repo_declared_names(args.repo)
    tokens_hex_rev = load_tokens_hex_reverse(args.repo)
    existing_keys = load_existing_edit_keys(args.repo)

    findings = []  # (line, severity, check, message)

    def add(line, severity, check, message):
        findings.append((line if line else 0, severity, check, message))

    # ---- gather declarations / var-reads / hex from every <style> block ---
    preview_decls = []      # (name, value, line)
    preview_var_reads = []  # (name, exact_text, line)
    preview_hex = []        # (hex, line)

    for start_line, raw_css in parser.style_chunks:
        clean = strip_css_comments(raw_css)
        for m in DECL_RE.finditer(clean):
            line = start_line + clean.count("\n", 0, m.start())
            preview_decls.append((m.group(1), m.group(2).strip(), line))
        for name, exact, pos in find_var_reads(clean):
            line = start_line + clean.count("\n", 0, pos)
            preview_var_reads.append((name, exact, line))
        for m in HEX_RE.finditer(clean):
            line = start_line + clean.count("\n", 0, m.start())
            preview_hex.append((m.group(0), line))

    # Inline style="" attributes are real CSS too (checks 1/2/6 should see them),
    # but their mere existence is ALSO check 7's HARNESS LEAK on its own.
    for line, value in parser.style_attrs:
        for m in DECL_RE.finditer(value if value.rstrip().endswith(";") else value + ";"):
            preview_decls.append((m.group(1), m.group(2).strip(), line))
        for name, exact, _pos in find_var_reads(value):
            preview_var_reads.append((name, exact, line))
        for m in HEX_RE.finditer(value):
            preview_hex.append((m.group(0), line))

    # ------------------------------------------------------------------
    # CHECK 1 — REDEFINED TOKEN (P0)
    # Fires when: the preview declares --name with a value that matches
    # NONE of the values repo CSS gives that same name in a :root block.
    # This is a defect, not a choice: the name is already spoken for, so
    # whichever value wins at port time silently repaints or resizes
    # whatever this preview approved. A legitimate reuse would use the
    # existing var(--name) instead of re-declaring it.
    # ------------------------------------------------------------------
    for name, val, line in preview_decls:
        if name in root_all:
            repo_vals = root_all[name]
            if not any(norm_val(val) == norm_val(rv) for rv, _fn in repo_vals):
                files = sorted(set(fn for _rv, fn in repo_vals))
                example_val, example_fn = repo_vals[0]
                add(line, "P0", "REDEFINED TOKEN",
                    f"{name}:{val} here vs {name}:{example_val} in assets/css/{example_fn} "
                    f"(also declared in: {', '.join('assets/css/' + f for f in files)}).")

    # ------------------------------------------------------------------
    # CHECK 2 — UNDECLARED PROPERTY (P0)
    # Fires when: var(--x) is read and --x is declared neither in this
    # file's own <style> blocks nor anywhere in repo CSS (:root or a
    # component base rule). A legitimate contextual token (declared only
    # on a specific component, not at :root) still counts as declared —
    # this only fires on a name with NO home anywhere.
    # ------------------------------------------------------------------
    declared_in_preview = set(name for name, _v, _l in preview_decls)
    for name, exact, line in preview_var_reads:
        if name in declared_in_preview or name in all_repo_names:
            continue
        add(line, "P0", "UNDECLARED PROPERTY",
            f'{exact} — "{name}" is declared neither in this file nor in any repo/assets/css/*.css rule.')

    # ------------------------------------------------------------------
    # CHECK 3 — DUPLICATE ID / UN-NAMESPACED ID
    # Fires when: an id string appears on more than one element (DUPLICATE),
    # or an id is under 3 characters or contains no hyphen (UN-NAMESPACED).
    # A bare id like "ok" or "x" is fine in isolation and a landmine the
    # moment this markup is merged next to anything else on the site.
    # ------------------------------------------------------------------
    by_id = {}
    for idval, line in parser.ids:
        by_id.setdefault(idval, []).append(line)
    for idval, lines in by_id.items():
        if len(lines) > 1:
            add(lines[1], "P1", "DUPLICATE ID",
                f'id="{idval}" also used at line {lines[0]} (and {len(lines)} times total).')
        if len(idval) < 3 or "-" not in idval:
            add(lines[0], "P1", "UN-NAMESPACED ID",
                f'id="{idval}" is under 3 characters or has no hyphen — not screen-prefixed.')

    # ------------------------------------------------------------------
    # CHECK 4 — EDIT KEY COLLISION
    # Fires when: a data-edit/data-cms key does not match the
    # screen:section:field shape production uses, OR the exact key string
    # already belongs to a production screen other than the one this
    # preview is mostly keyed to (its own most common screen prefix).
    # Reusing that screen's own prefix consistently (rebuilding that same
    # screen) is expected and NOT flagged; borrowing a different screen's
    # key is the defect — it silently aliases this preview's copy onto
    # whatever the existing key already renders.
    # ------------------------------------------------------------------
    prefixes = [k.split(":", 1)[0] for k, _l, _t in parser.data_edit if ":" in k]
    dominant = Counter(prefixes).most_common(1)[0][0] if prefixes else None
    seen_keys = set()
    for key, line, _tag in parser.data_edit:
        if (key, line) in seen_keys:
            continue
        seen_keys.add((key, line))
        if not EDIT_SHAPE_RE.match(key):
            add(line, "P1", "EDIT KEY COLLISION",
                f'data-edit="{key}" does not match screen:section:field.')
            continue
        screen = key.split(":", 1)[0]
        if key in existing_keys and dominant and screen != dominant:
            add(line, "P1", "EDIT KEY COLLISION",
                f'data-edit="{key}" already exists in production under screen "{screen}", '
                f'but this preview\'s own keys are mostly "{dominant}" — verify before keeping it.')

    # ------------------------------------------------------------------
    # CHECK 5 — BLOCK PAIRING
    # Fires when: a data-block element has no ancestor carrying
    # data-block-list (collected during parse — see PreviewParser), or a
    # data-block-list container closes having satisfied no data-block
    # child. Either half alone means the edit layer has nowhere, or
    # nothing, to save a reorder to.
    # ------------------------------------------------------------------
    for line, val in parser.unpaired_block:
        add(line, "P1", "BLOCK PAIRING",
            f'data-block="{val}" has no ancestor carrying data-block-list.')
    for line, val in parser.empty_dbl:
        add(line, "P1", "BLOCK PAIRING",
            f'data-block-list="{val}" has no data-block child.')

    # ------------------------------------------------------------------
    # CHECK 6 — HARDCODED COLOUR
    # Fires when: a hex literal in the preview equals (case/format
    # normalized) a value tokens.css already gives a named token. Using
    # the literal instead of var(--that-token) is a defect because it
    # stops hearing about it the next time that token is retuned —
    # exactly how tokens.css describes three prior documents disagreeing
    # on the "done" green before one of them was picked as the answer.
    # ------------------------------------------------------------------
    seen_hex = set()
    for hexval, line in preview_hex:
        nh = normalize_hex(hexval)
        if not nh or nh not in tokens_hex_rev:
            continue
        if (nh, line) in seen_hex:
            continue
        seen_hex.add((nh, line))
        names = tokens_hex_rev[nh]
        add(line, "P1", "HARDCODED COLOUR",
            f'{hexval} matches tokens.css {"/".join("var(" + n + ")" for n in names)} — use the token.')

    # ------------------------------------------------------------------
    # CHECK 7 — HARNESS LEAK
    # Fires when: a class starting pk- is used at or after the
    # PK:CONTENT-BOUNDARY comment (i.e. inside what would actually be
    # ported), or ANY element anywhere carries a literal inline style=""
    # attribute. The toolbar/stage chrome above the boundary is exempt by
    # design — that scaffolding is meant to say pk-*; it is deleted
    # wholesale at port time specifically because nothing past the
    # boundary should need it.
    # ------------------------------------------------------------------
    for line, tag, cls in parser.pk_leaks:
        add(line, "P1", "HARNESS LEAK",
            f'<{tag} class="…{cls}…"> uses a pk- class past PK:CONTENT-BOUNDARY — it will be deleted at port time.')
    for line, tag in parser.inline_style_elems:
        add(line, "P1", "HARNESS LEAK",
            f'<{tag} style="…"> — inline style is invisible to this checker and to the edit layer; move it to a class.')

    # ---- report ----
    findings.sort(key=lambda f: f[0])
    for line, severity, check, message in findings:
        print(f"[{severity}] {check} — {args.preview}:{line}: {message}")

    print()
    if findings:
        print(f"{len(findings)} findings")
        p0 = any(sev == "P0" for _l, sev, _c, _m in findings)
        if p0:
            print("VERDICT: DO NOT SEND FOR PORTING — fix the P0 findings first, then re-run.")
        else:
            print("VERDICT: FIX BEFORE PORTING — no P0s, but every line above is real work saved later.")
    else:
        print("no findings")
        print("VERDICT: MECHANICALLY CLEAN — still wants a human port review before it ships.")

    sys.exit(0)


if __name__ == "__main__":
    main()
