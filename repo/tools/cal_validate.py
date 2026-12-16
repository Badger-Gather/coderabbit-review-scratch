#!/usr/bin/env python3
"""Calibration for tools/validate_content.py.

A green gate means nothing until you have watched it go red. This copies the repo to a temp
directory, breaks one thing at a time, and asserts the gate catches it — plus two NEGATIVE
cases that assert the gate stays quiet when nothing is actually wrong.

    python3 tools/cal_validate.py .

Prints "n/n" and exits 0 when every case behaves. Slice with CAL_FROM / CAL_TO.
"""
import json
import os
import pathlib
import shutil
import subprocess
import sys
import tempfile

HERE = pathlib.Path(__file__).resolve().parent


def run(root):
    r = subprocess.run([sys.executable, str(HERE / "validate_content.py"), str(root)],
                       capture_output=True, text=True)
    return r.returncode, r.stdout


def load(root, rel):
    return json.loads((root / rel).read_text(encoding="utf-8"))


def save(root, rel, obj):
    (root / rel).write_text(json.dumps(obj, indent=1), encoding="utf-8")


# Each case: (name, mutate(root), expect_fail, needle) — needle must appear in the output.
def break_json(root):
    (root / "modules" / "links.json").write_text("{ oops, not json ", encoding="utf-8")


def break_dupe_id(root):
    reg = load(root, "modules/registry.json")
    reg["modules"].append(dict(reg["modules"][0]))
    save(root, "modules/registry.json", reg)


def break_no_renderer(root):
    reg = load(root, "modules/registry.json")
    reg["modules"][0]["type"] = "carousel"
    reg["modules"][0]["status"] = "live"
    save(root, "modules/registry.json", reg)


def break_bad_area(root):
    reg = load(root, "modules/registry.json")
    reg["modules"][0]["area"] = "outreach"
    save(root, "modules/registry.json", reg)


def break_missing_data(root):
    reg = load(root, "modules/registry.json")
    for m in reg["modules"]:
        if m.get("data"):
            m["data"] = "modules/does-not-exist.json"
            break
    save(root, "modules/registry.json", reg)


def break_missing_photo(root):
    reg = load(root, "modules/registry.json")
    reg["home"]["heroPhoto"] = "no-such-photo.jpg"
    save(root, "modules/registry.json", reg)


def break_external_no_url(root):
    reg = load(root, "modules/registry.json")
    for m in reg["modules"]:
        if m.get("type") == "external":
            m.pop("url", None)
            break
    save(root, "modules/registry.json", reg)


def break_orphan(root):
    (root / "modules" / "leftover.json").write_text("{}", encoding="utf-8")


def break_missing_alt(root):
    reg = load(root, "modules/registry.json")
    reg["gallery"][0].pop("alt", None)
    save(root, "modules/registry.json", reg)


# --- NEGATIVE cases: the gate must stay quiet -----------------------------------------
def neg_new_type_with_renderer(root):
    """A genuinely new module type, WITH its renderer added to app.js, is not a defect.

    This is the case a hardcoded allowlist would fail: it would call the first new renderer
    a defect. If this case ever goes red, someone has replaced the derivation with a list.
    """
    app = root / "assets" / "js" / "app.js"
    app.write_text(app.read_text(encoding="utf-8") +
                   '\n/* cal */ function _cal(m){ if (m.type === "carousel") return 1; }\n',
                   encoding="utf-8")
    reg = load(root, "modules/registry.json")
    # Retype a module that already carries a data file, so the only thing this case can
    # provoke is the renderer check itself.
    for m in reg["modules"]:
        if m.get("data") and m.get("status") == "live":
            m["type"] = "carousel"
            break
    save(root, "modules/registry.json", reg)


def neg_code_loaded_file(root):
    """A module file fetched by the JS, with no registry entry, is not an orphan.

    Earned: the first run of the orphan check reported modules/contacts.json and
    modules/link-registry.json as dead. Both are loaded by app.js. The fix was to widen the
    derivation, not to allowlist the two names.
    """
    (root / "modules" / "codeonly.json").write_text("{}", encoding="utf-8")
    app = root / "assets" / "js" / "app.js"
    app.write_text(app.read_text(encoding="utf-8") +
                   '\n/* cal */ var _calSrc = "modules/codeonly.json";\n', encoding="utf-8")


def neg_untouched(root):
    """The repo as it stands must not produce a P1."""
    return


# (name, mutate, expect_fail, must_appear, must_not_appear)
CASES = [
    ("malformed module JSON", break_json, True, "is not valid JSON", None),
    ("duplicate module id", break_dupe_id, True, "duplicate module id", None),
    ("type with no renderer", break_no_renderer, True, "has no renderer in app.js", None),
    ("area that does not exist", break_bad_area, True, "is not one of the defined areas", None),
    ("data file that does not exist", break_missing_data, True, "does not exist", None),
    ("photo that does not exist", break_missing_photo, True, "no such file exists", None),
    ("external module with no url", break_external_no_url, True, "requires a url", None),
    ("orphaned module file", break_orphan, False, "nothing points at it", None),
    ("gallery image with no alt", break_missing_alt, False, "has no alt", None),
    ("NEGATIVE new type with a renderer", neg_new_type_with_renderer, False, None,
     "has no renderer"),
    ("NEGATIVE file loaded only by the JS", neg_code_loaded_file, False, None, "codeonly.json"),
    ("NEGATIVE repo as it stands", neg_untouched, False, None, None),
]


def main():
    src = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()
    lo = int(os.environ.get("CAL_FROM", 0))
    hi = int(os.environ.get("CAL_TO", len(CASES)))
    passed = 0
    cases = CASES[lo:hi]
    for name, mutate, expect_fail, needle, absent in cases:
        with tempfile.TemporaryDirectory() as td:
            root = pathlib.Path(td) / "repo"
            shutil.copytree(src, root, ignore=shutil.ignore_patterns(
                ".git", "node_modules", "__pycache__"))
            mutate(root)
            code, out = run(root)
            why = []
            if (code != 0) != expect_fail:
                why.append("exit %d with expect_fail=%s" % (code, expect_fail))
            if needle and needle not in out:
                why.append("expected %r in output" % needle)
            if absent and absent in out:
                why.append("did not expect %r in output" % absent)
            print("%-42s %s" % (name, "ok" if not why else "FAILED"))
            if why:
                print("    " + "; ".join(why))
                print("    " + "\n    ".join(out.splitlines()[-12:]))
            passed += not why
    print("\n%d/%d" % (passed, len(cases)))
    return 0 if passed == len(cases) else 1


if __name__ == "__main__":
    sys.exit(main())
