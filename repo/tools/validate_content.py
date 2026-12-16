#!/usr/bin/env python3
"""Content gate for the Badger Supports Intranet.

Checks that the registry, the module JSON files, the images on disk and the renderers in
app.js all agree. Run from the repo root:

    python3 tools/validate_content.py .

Exit code 1 if any P1 is found, 0 otherwise. P2 findings are printed but do not fail.
In GitHub Actions, findings are also emitted as ::error / ::warning annotations.

Design note, and the reason this file is longer than a JSON Schema would be: the set of
legitimate module TYPES is derived from app.js, not hardcoded here. A list of known-good
names calls the first new renderer a defect. If you add a type, add its renderer — the gate
follows. See the calibration harness in tools/cal_validate.py.
"""
import json
import os
import pathlib
import re
import sys

IMG_EXT = {".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp"}
CI = bool(os.environ.get("GITHUB_ACTIONS"))

findings = []


def p1(where, msg):
    findings.append(("P1", where, msg))


def p2(where, msg):
    findings.append(("P2", where, msg))


def renderable_types(app_js):
    """Every string literal compared against a module's .type anywhere in app.js.

    Derived, deliberately. `soon` is absent from this set on purpose: it is a STATUS that
    falls through to the default branch, and is allowed for by the caller rather than by
    widening this derivation.
    """
    return set(re.findall(r'\bm\.type\s*===\s*["\']([A-Za-z0-9_-]+)["\']', app_js))


def image_keys(root):
    """Mirror fold_preview.py's keying: paths relative to assets/img, plus bare filenames."""
    base = root / "assets" / "img"
    keys = set()
    if not base.is_dir():
        return keys
    for p in sorted(base.rglob("*")):
        if p.is_file() and p.suffix.lower() in IMG_EXT:
            keys.add(str(p.relative_to(base)).replace("\\", "/"))
            keys.add(p.name)
    return keys


def check_photo(imgs, ref, where, alt, alt_field):
    if not ref:
        return
    if ref not in imgs:
        p1(where, 'photo "%s" is referenced but no such file exists under assets/img/' % ref)
    if alt is None:
        p2(where, 'photo "%s" has no %s (set it, or set it to "" if the image is decorative)'
           % (ref, alt_field))


def main():
    root = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()

    app_path = root / "assets" / "js" / "app.js"
    if not app_path.exists():
        print("FATAL: assets/js/app.js not found — is %s the repo root?" % root)
        return 2
    types = renderable_types(app_path.read_text(encoding="utf-8"))
    if len(types) < 5:
        # The derivation itself is broken (refactor changed the dispatch shape). Say so rather
        # than reporting every module as having no renderer.
        print("FATAL: derived only %d module types from app.js (%s). The dispatch shape in "
              "app.js changed — fix renderable_types() rather than the modules." %
              (len(types), ", ".join(sorted(types)) or "none"))
        return 2

    # --- every modules/*.json parses ------------------------------------------------
    mod_dir = root / "modules"
    on_disk, parsed = set(), {}
    for p in sorted(mod_dir.glob("*.json")):
        rel = "modules/" + p.name
        on_disk.add(rel)
        try:
            parsed[rel] = json.loads(p.read_text(encoding="utf-8"))
        except json.JSONDecodeError as e:
            p1(rel, "is not valid JSON: %s (line %d, column %d)" % (e.msg, e.lineno, e.colno))

    reg = parsed.get("modules/registry.json")
    if reg is None:
        p1("modules/registry.json", "missing or unparseable — nothing else can be checked")
        return report()

    for key in ("home", "areas", "modules", "gallery"):
        if key not in reg:
            p1("modules/registry.json", 'top-level key "%s" is missing' % key)
    if not isinstance(reg.get("areas"), list) or not isinstance(reg.get("modules"), list):
        p1("modules/registry.json", '"areas" and "modules" must both be lists')
        return report()

    imgs = image_keys(root)

    # --- areas ----------------------------------------------------------------------
    area_ids = []
    for i, a in enumerate(reg["areas"]):
        where = "modules/registry.json areas[%d]" % i
        aid = a.get("id")
        if not aid:
            p1(where, "has no id")
        else:
            if aid in area_ids:
                p1(where, 'duplicate area id "%s"' % aid)
            area_ids.append(aid)
        for field in ("title", "blurb"):
            if not a.get(field):
                p1(where, 'area "%s" has no %s' % (aid or "?", field))
        check_photo(imgs, a.get("photo"), where, a.get("photoAlt"), "photoAlt")

    # --- modules --------------------------------------------------------------------
    seen_ids, referenced = set(), set()
    for i, m in enumerate(reg["modules"]):
        mid = m.get("id") or "?"
        where = 'modules/registry.json modules[%d] ("%s")' % (i, mid)

        if not m.get("id"):
            p1(where, "has no id")
        elif mid in seen_ids:
            p1(where, 'duplicate module id "%s" — ids must be unique and permanent' % mid)
        seen_ids.add(mid)

        for field in ("title", "desc", "type", "status"):
            if not m.get(field):
                p1(where, "has no %s" % field)

        mtype, status = m.get("type"), m.get("status")

        # A type is legitimate if app.js renders it, or if the module is marked soon (which
        # renders the default in-progress branch).
        if mtype and mtype not in types and status != "soon":
            p1(where, 'type "%s" has no renderer in app.js (renderable: %s). Either add the '
                      'renderer or set status "soon".' % (mtype, ", ".join(sorted(types))))
        if status and status not in ("live", "soon"):
            p2(where, 'status "%s" is neither "live" nor "soon" — intentional?' % status)

        area = m.get("area")
        if area is None:
            p1(where, "has no area (use \"\" for a module with no area, like legal)")
        elif area != "" and area not in area_ids:
            p1(where, 'area "%s" is not one of the defined areas (%s)'
               % (area, ", ".join(area_ids)))
        for extra in m.get("alsoIn", []) or []:
            if extra not in area_ids:
                p1(where, 'alsoIn "%s" is not one of the defined areas' % extra)
            if extra == area:
                p2(where, 'alsoIn repeats the module\'s own area "%s"' % extra)

        if mtype == "external":
            url = m.get("url") or ""
            if not url:
                p1(where, 'type "external" requires a url')
            elif not url.startswith("https://"):
                p1(where, 'url "%s" is not https' % url)
            if m.get("data"):
                p2(where, 'type "external" also carries a data file — one of the two is unused')

        data = m.get("data")
        if data:
            referenced.add(data)
            if not (root / data).exists():
                p1(where, 'data file "%s" does not exist' % data)
            elif data not in parsed and data in on_disk:
                pass  # already reported as a parse failure above
        elif status == "live" and mtype not in ("external", "directory"):
            p2(where, 'is live with no data file and type "%s" — content comes from where?'
               % mtype)

    # --- orphans --------------------------------------------------------------------
    # A module file is reachable three ways, and all three are legitimate: a registry entry's
    # `data`, a fetch from the JS, or a reference from another module file (link-registry is
    # consumed this way). Derive reachability from all three rather than keeping a list of
    # known-good filenames — a list would call the next legitimately code-loaded file dead.
    corpus = []
    for js in sorted((root / "assets" / "js").glob("*.js")):
        corpus.append(js.read_text(encoding="utf-8", errors="ignore"))
    idx = root / "index.html"
    if idx.exists():
        corpus.append(idx.read_text(encoding="utf-8", errors="ignore"))
    for rel, obj in parsed.items():
        if rel != "modules/registry.json":
            corpus.append(json.dumps(obj))
    corpus = "\n".join(corpus)

    for rel in sorted(on_disk - referenced - {"modules/registry.json"}):
        name = rel.split("/")[-1]
        if rel in corpus or name in corpus:
            continue
        p2(rel, "exists on disk but nothing points at it — no registry entry, no reference in "
                "the JS, no reference from another module file (dead file, or a missing "
                "registry entry)")

    # --- home and gallery -----------------------------------------------------------
    home = reg.get("home") or {}
    check_photo(imgs, home.get("heroPhoto"), "modules/registry.json home",
                home.get("heroAlt"), "heroAlt")
    for i, g in enumerate(reg.get("gallery") or []):
        where = "modules/registry.json gallery[%d]" % i
        check_photo(imgs, g.get("photo"), where, g.get("alt"), "alt")
        if not g.get("caption"):
            p2(where, "has no caption")

    return report()


def report():
    p1s = [f for f in findings if f[0] == "P1"]
    p2s = [f for f in findings if f[0] == "P2"]
    for level, where, msg in findings:
        line = "%s  %s: %s" % (level, where, msg)
        print(line)
        if CI:
            print("::%s::%s: %s" % ("error" if level == "P1" else "warning", where, msg))
    print("\n%d P1, %d P2" % (len(p1s), len(p2s)))
    if CI:
        summary = os.environ.get("GITHUB_STEP_SUMMARY")
        if summary:
            with open(summary, "a", encoding="utf-8") as fh:
                fh.write("### Content gate\n\n%d P1, %d P2\n\n" % (len(p1s), len(p2s)))
                for level, where, msg in findings:
                    fh.write("- **%s** `%s` — %s\n" % (level, where, msg))
    return 1 if p1s else 0


if __name__ == "__main__":
    sys.exit(main())
