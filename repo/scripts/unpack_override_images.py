#!/usr/bin/env python3
"""unpack_override_images.py — the other half of the editor's "Download the replaced photos"
export (repo/assets/js/editor.js), and item 3(b) of ops/sdd/IMAGES-brief.yml.

Nicholas's ruling, 9 August 2026, in his own words: "I need the photos to be in the public
repo." The export gets the bytes out of the live site's database and onto a person's own
machine as one JSON file. This script is the other half: it takes that JSON file and writes
each photo into repo/assets/img/overrides/ as a real image file, under the suggested filename
the export already worked out from the override's key. repo/scripts/fold_preview.py already
walks assets/img/ on every refold, so a file dropped here is picked up automatically on the
next fold — nothing here touches the manifest, imgSrc(), or any module JSON.

WHAT THIS DOES NOT DO: it does not reach the live site, and it does not commit anything. It is
the last of three steps, and the first two are a person's, not this script's: open the live
editor, use the export, hand the resulting JSON file to whoever runs this. See
ops/sdd/IMAGES-report.yml's own last-mile note for why this dispatch cannot skip straight to
"the photos are in the repo" — the real photos live only in the production database, and
nothing running in this container can reach it.

    python3 repo/scripts/unpack_override_images.py replaced-photos.json
    python3 repo/scripts/unpack_override_images.py replaced-photos.json --out /tmp/scratch
    python3 repo/scripts/unpack_override_images.py replaced-photos.json --force

Talks to no server — it is pure file I/O, offline, start to finish — and imports nothing
outside the standard library, so it needs nothing installed to run. Refuses to overwrite a
file that already exists unless told --force; skipping is not an error, so one bad entry does
not stop the rest of the file from unpacking. THE RESULT IS ITS STDOUT: one line per image,
"wrote" or "skipped", and a one-line summary at the end.
"""
import argparse
import base64
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parent
DEFAULT_OUT = REPO / "assets" / "img" / "overrides"

# The same two, and only two, source types the server (netlify/lib/store.mjs's checkImage) and
# the Mock ever accept into an override image row — JPEG everywhere, PNG too for icons and
# diagrams. Matched case-sensitively on purpose: this is checking the export's own output, not
# guessing at a hand-edited file.
DATA_URL_RE = re.compile(r"^data:image/(jpeg|png);base64,(.*)$", re.DOTALL)
EXT_FOR = {"jpeg": "jpg", "png": "png"}


def slug(key):
    """The same derivation editor.js's downloadReplacedImages() uses, so a `filename` field
    that is missing or empty (a hand-built JSON file, not the export's own) still gets a
    sensible, stable name rather than failing the whole entry."""
    s = re.sub(r"[^a-z0-9]+", "-", str(key or "").lower()).strip("-")
    return s or "image"


def safe_name(name, fallback):
    """A `filename` from the JSON file is data, not a path: strip any directory component and
    keep only characters safe on every filesystem this project targets, so nothing in this
    file can point outside --out or collide with a dotfile. Falls back to `fallback` (already
    a safe slug) if nothing usable survives."""
    base = Path(str(name or "")).name  # drop any "../" or absolute-path component
    base = re.sub(r"[^A-Za-z0-9._-]+", "-", base).strip("-.")
    return base or fallback


def main(argv):
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("json_file", help="the file 'Download the replaced photos' saved")
    p.add_argument("--out", default=str(DEFAULT_OUT),
                    help="directory to write into (default: repo/assets/img/overrides)")
    p.add_argument("--force", action="store_true",
                    help="overwrite a file that already exists (default: skip it)")
    args = p.parse_args(argv)

    src = Path(args.json_file)
    if not src.exists():
        print(f"unpack_override_images: no such file — {src}")
        return 1
    try:
        doc = json.loads(src.read_text(encoding="utf-8"))
    except (OSError, ValueError) as e:
        print(f"unpack_override_images: could not read {src} as JSON — {e}")
        return 1

    images = doc.get("images") if isinstance(doc, dict) else doc
    if not isinstance(images, list):
        print(f"unpack_override_images: {src} has no `images` list — nothing to unpack")
        return 1

    out_dir = Path(args.out)
    written, skipped = 0, 0
    for i, entry in enumerate(images):
        if not isinstance(entry, dict):
            print(f"  skipped (entry {i} is not an object)")
            skipped += 1
            continue
        key = entry.get("key", "")
        data_url = str(entry.get("dataUrl", "") or "")
        m = DATA_URL_RE.match(data_url)
        if not m:
            print(f"  skipped (bad data URL): {key or ('entry ' + str(i))}")
            skipped += 1
            continue
        fallback = slug(key) + "." + EXT_FOR[m.group(1)]
        name = safe_name(entry.get("filename", ""), fallback)
        try:
            raw = base64.b64decode(m.group(2), validate=True)
        except (base64.binascii.Error, ValueError) as e:
            print(f"  skipped (bad base64): {name} — {e}")
            skipped += 1
            continue
        target = out_dir / name
        if target.exists() and not args.force:
            print(f"  skipped (exists): {name}")
            skipped += 1
            continue
        out_dir.mkdir(parents=True, exist_ok=True)
        target.write_bytes(raw)
        print(f"  wrote: {name} ({len(raw)} bytes)")
        written += 1

    print(f"unpack_override_images: {written} written, {skipped} skipped -> {out_dir}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
