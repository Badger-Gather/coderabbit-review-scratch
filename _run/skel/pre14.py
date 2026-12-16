# Router edits batches 14 and 14b need: area pages and the pages with no registry type pick their own shape.
from pathlib import Path
p = Path('repo/assets/js/app.js'); s = p.read_text()
old = '    if (page === "area" && parts[1]) return { key: "_", n: modulesOf(parts[1]).length };'
new = '''    /* AN AREA PAGE HAS ITS OWN SHAPE — 27 August 2026, the skeleton run's batch 14. It used to
       borrow the shared shape with the module count filled in, and every area page opens with a
       header block the shared shape knew nothing about. */
    if (page === "area" && parts[1]) return { key: "area", n: 0 };
    /* THE PAGES WITH NO REGISTRY TYPE — Events, Account, a person, Announcements, the notice —
       chose the shared shape by falling through. Each is its own page and now says so. */
    if (page === "events" || page === "account" || page === "person" || page === "announcements" || page === "notice") return { key: page, n: 0 };'''
assert s.count(old) == 1; p.write_text(s.replace(old, new, 1)); print('skelShapeFor: area and the no-type pages pick their own shape')
