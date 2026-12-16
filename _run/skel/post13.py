# After batch 13 rewrote home / admin / skills, the calibration's anchors must read exactly as app.js does.
import json, re
from pathlib import Path
app = Path('repo/assets/js/app.js').read_text()
cal = Path('gates/cal_skeleton.mjs'); s = cal.read_text()
def line_for(key):
    m = re.search(r'^    ' + re.escape(key) + r':\s*\{[^\n]*$', app, re.M); assert m, key; return m.group(0)
home, admin, skills = line_for('home'), line_for('admin'), line_for('skills')
s = re.sub(r"const HOME_LINE = '[^\n]*';", "const HOME_LINE = " + json.dumps(home).replace('"', "'", 1)[:-1].replace('"', "'") + "';" if False else "const HOME_LINE = " + repr(home) + ";", s)
s = re.sub(r"const SKILLS_LINE = '[^\n]*';", "const SKILLS_LINE = " + repr(skills) + ";", s)
old_admin_break = "    break: () => editApp('    admin:     { bar: 1, panel: 1, lines: 8 },',\n                         '    admin:     { bar: 1, panel: 1, cols: 3, cards: 3, img: 1, lines: 8 },', true),"
assert s.count(old_admin_break) == 1
s = s.replace(old_admin_break, "    break: () => editApp(" + repr(admin) + ",\n                         '    admin:     { bar: 1, panel: 1, cols: 3, cards: 3, img: 1, lines: 8 },', true),")
s = s.replace("    break: () => editApp(HOME_LINE, '    home:      { hero: 1, subhead: 1 },', true),",
              "    break: () => editApp(HOME_LINE, '    home:      { seq: [\"hero\", \"text:1\"] },', true),")
cal.write_text(s); print('cal_skeleton anchors follow batch 13:', home[:40], '|', admin[:40], '|', skills[:40])
