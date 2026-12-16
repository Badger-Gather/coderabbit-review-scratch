"""Every string the EXPORTABLE COPY SHEET carries, one JSON array.

Not `collect()` alone, and that distinction cost a measurement. `export_copy.collect()` returns
(build, provided): the build rows are dicts carrying their text, but the PROVIDED rows are
`(key, why)` TUPLES WITH NO TEXT — content transcribed from somebody else's document, which
collect() deliberately drops from its own output.

`tools/export_copy_review.py` is what actually builds the workbook, and it keeps those 214 rows by
re-walking the module files. So reading collect() alone:
  · MISSED 210 distinct strings the sheet really carries — the compliance training's section
    titles among them, which is how "Start Here", "Programming" and "Communications" sat in the
    unreachable pool while a director could already reword them in the spreadsheet; and
  · ADDED garbage, because a naive textof() on a (key, why) tuple returns the WHY —
    "transcribed from the author's compliance deck" — as if it were a member-facing string.

Same shape as reading copy-index.js instead of the sheet: two artefacts, one question, and the
wrong one answered. Read what the workbook holds.
"""
import io, json, os, sys
import importlib.util

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "repo", "scripts"))
import export_copy as ec

def _review_module():
    path = os.path.join(ROOT, "tools", "export_copy_review.py")
    spec = importlib.util.spec_from_file_location("ecr", path)
    mod = importlib.util.module_from_spec(spec)
    try:
        spec.loader.exec_module(mod)
    except SystemExit:
        pass          # it calls main() under __main__ only; a stray exit must not lose the module
    return mod

def rows():
    """Every sheet string with the STEM that produced it. One reader, a richer answer.

    The stem matters because tools/import_copy_review.py applies a row BY KEY, never by text:
    an app.js row is patched at the scanner's byte offsets for that one literal, and a module
    JSON row is assigned at that row's path. So a row whose stem is "app" or "index" changes
    exactly ONE literal in the source. If an unkeyed element on the page happens to render the
    same words from a DIFFERENT literal, the sheet cannot reach it — and a test that asks only
    "are these words in the sheet" cannot tell the two apart.

    Emitted so the pass can report that difference instead of averaging over it. Reading the
    stems from a second walk of the repo would be the same two-artefacts-one-question mistake
    this file exists to prevent, so they come from the same collect() call as the text.
    """
    out = {}
    def put(t, stem):
        t = str(t or "").strip()
        if t:
            out.setdefault(t, set()).add(stem or "?")
    build, _provided = ec.collect(os.path.join(ROOT, "repo"))
    for r in build:
        if isinstance(r, dict):
            put(r.get("text"), r.get("stem"))
    # the transcribed rows, with the words collect() dropped
    try:
        ecr = _review_module()
        for r in ecr.provided_full_rows(os.path.join(ROOT, "repo"), ec):
            put(r.get("text"), r.get("stem") or "provided")
    except Exception as e:
        sys.stderr.write("export_texts: could not read the provided rows (%s) — the sheet will "
                         "look ~210 strings smaller than it is\n" % e)
    return out

def texts():
    return sorted(rows())

if __name__ == "__main__":
    if "--stems" in sys.argv:
        sys.stdout.write(json.dumps({k: sorted(v) for k, v in rows().items()}))
    else:
        sys.stdout.write(json.dumps(texts()))
