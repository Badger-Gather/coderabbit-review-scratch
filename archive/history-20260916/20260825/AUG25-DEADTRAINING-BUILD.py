#!/usr/bin/env python3
"""
AUG25-DEADTRAINING-BUILD.py — delete a renderer nothing calls, and repoint the case that
                              was calibrating against it.

renderTraining() has ONE occurrence in app.js: its own definition. `m.type === "training"`
dispatches to renderTrainingHub(). It also reads `d.items.forEach` against
repo/modules/training.json, which has no `items` key at all, so it could never have run
against the data it names.

WHY IT MATTERED. gates/cal_rules.mjs case 4 worked by damaging the fold label inside it and
requiring gates/rules.mjs to report [label]. The alarm could not sound, because the code never
ran. The previous handoff diagnosed this as a fixture problem — "the training fold renders
inside it.steps.map(), so it exists only when a training item has steps" — which describes a
guard inside unreachable code.

WHERE THE CASE GOES INSTEAD. repo/modules/report.json's `universityTitle` is the label on a
real <details> that renderReport() draws on #/module/report, a route the gate already walks —
and report.json is already one of the four files the calibration backs up and restores, so the
case needs no new file in that set. Verified before this edit: the fold renders, and putting
"The exact wording" in that field produces the [label] finding on #/module/report.

`app:training:show-me-how` goes with the function. It was that renderer's only use.

  python3 AUG25-DEADTRAINING-BUILD.py --apply
  python3 AUG25-DEADTRAINING-BUILD.py --revert --apply
"""
import sys, os, io

ROOT = os.path.dirname(os.path.abspath(__file__))
APPLY  = "--apply"  in sys.argv
REVERT = "--revert" in sys.argv
EDITS = []
def edit(p, b, a, l): EDITS.append((p, b, a, l))
def read(p):
    with io.open(os.path.join(ROOT, p), encoding="utf-8") as f: return f.read()
def write(p, t):
    with io.open(os.path.join(ROOT, p), "w", encoding="utf-8") as f: f.write(t)

DEAD = '  function renderTraining(m, back) {\n    var d = DATA.modules[m.id], c = moduleDone(m), pct = c.total ? Math.round(100 * c.done / c.total) : 0;\n    var html = pageHead(back, ed("module:" + m.id + ":title", d.title, "h1")) + flow("pair", ed("module:" + m.id + ":intro", d.intro, "p")) +\n      flow("pair", \'<div class="progress-line" style="max-width:420px"><div class="progressbar"><span style="width:\' + pct + \'%"></span></div>\' +\n        \'<span class="progress-num" id="prog-num">\' + c.done + " / " + c.total + "</span></div>") + "<div class=\\"card\\" data-flow=\\"section\\">";\n    d.items.forEach(function (it) {\n      var key = m.id + ":" + it.id, done = !!PROGRESS[key];\n      html += \'<div class="item-row\' + (done ? " done" : "") + \'" id="row-\' + esc(it.id) + \'">\' +\n        \'<button type="button" class="item-check" data-key="\' + esc(key) + \'" aria-pressed="\' + done + \'" aria-label="Mark \' + esc(it.title) + \' done">\' + (done ? icon("i-check") : "") + "</button>" +\n        "<div><h3>" + esc(it.title) + "</h3><p>" + esc(it.when) + "</p>" +\n        ("<details class=\\"steps\\"><summary>" + edb("app:training:show-me-how", "View Instructions") + "</summary><ol>") + it.steps.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ol></details></div></div>";\n    });\n    $view.innerHTML = html + "</div>";\n    $view.querySelectorAll(".item-check").forEach(function (btn) {\n      btn.addEventListener("click", function () {\n        var key = btn.getAttribute("data-key"), making = !PROGRESS[key];\n        PROGRESS[key] = making;\n        var row = document.getElementById("row-" + key.split(":")[1]);\n        row.classList.toggle("done", making);\n        btn.innerHTML = making ? icon("i-check") : "";\n        btn.setAttribute("aria-pressed", String(making));\n        var c2 = moduleDone(m);\n        document.getElementById("prog-num").textContent = c2.done + " / " + c2.total;\n        $view.querySelector(".progressbar span").style.width = (c2.total ? Math.round(100 * c2.done / c2.total) : 0) + "%";\n        api(making ? "complete" : "uncomplete", { moduleId: m.id, itemId: key.split(":")[1] }).then(function (res) {\n          if (!res.ok) { toast(res.error || edt("app:training:that-did-not-save", "Changes weren’t saved. Try again.")); }\n        });\n      });\n    });\n  }\n'

NOTE = ("  /* renderTraining() WAS HERE and is gone, 25 August 2026. Nothing called it — one\n"
        "     occurrence in this file, its own definition — and `m.type === \"training\"` has\n"
        "     dispatched to renderTrainingHub() for as long as that function has existed. It also\n"
        "     read `d.items.forEach` against repo/modules/training.json, which has no `items` key,\n"
        "     so it could not have run against the data it named.\n"
        "     It was not harmless: gates/cal_rules.mjs case 4 damaged the fold label inside it and\n"
        "     waited for an alarm that could never sound, and the miss was written up twice as a\n"
        "     fixture problem. Dead code does not sit still; it absorbs the attention of whatever\n"
        "     is pointed at it. */\n")

edit("repo/assets/js/app.js", DEAD, NOTE, "app.js — renderTraining() deleted")

CAL = "gates/cal_rules.mjs"

edit(CAL,
 "  [JS, 'The exact wording'],\n",
 "  [JSON_R, 'The exact wording'],\n",
 "cal_rules — the dirty-tree guard follows the case to report.json")

edit(CAL,
 "  ['a fold label describes its content again', () => {\n"
 "    const s = readFileSync(JS, 'utf8');\n"
 "    const out = s.replace('edb(\"app:training:show-me-how\", \"View Instructions\")',\n"
 "                          'edb(\"app:training:show-me-how\", \"The exact wording\")');\n"
 "    if (out === s) throw new Error('calibration target string not found - the break did not apply');\n"
 "    writeFileSync(JS, out);\n"
 "  }, /\\[label\\]/],\n",
 "  /* REPOINTED 25 August 2026, for the second time, and this time the reason was not a moved\n"
 "     anchor. It broke the fold label inside app.js's renderTraining(), and NOTHING CALLS\n"
 "     renderTraining() — one occurrence in the file, its own definition, while `type ===\n"
 "     \"training\"` dispatches to renderTrainingHub(). The break applied, the guard was\n"
 "     satisfied, and no alarm could ever sound because the code does not run. Reported MISSED\n"
 "     twice, written up twice as a fixture problem, and the function is deleted in the same\n"
 "     commit as this edit.\n"
 "     `universityTitle` is the label on a real <details> that renderReport() draws on\n"
 "     #/module/report — a route this gate already walks, in a file it already backs up and\n"
 "     restores. Verified by hand before this edit: the fold renders, and this break produces\n"
 "       P2 [label] a fold label describes its content instead of naming it on #/module/report\n"
 "     which is the finding this case has always required. */\n"
 "  ['a fold label describes its content again', () => {\n"
 "    const d = JSON.parse(readFileSync(JSON_R, 'utf8'));\n"
 "    if (!d.universityTitle) throw new Error('calibration target universityTitle not found - the break did not apply');\n"
 "    d.universityTitle = 'The exact wording';\n"
 "    writeFileSync(JSON_R, JSON.stringify(d, null, 1));\n"
 "  }, /\\[label\\]/],\n",
 "cal_rules — case 4 moves to a fold that actually renders")

def run():
    order = list(reversed(EDITS)) if REVERT else EDITS
    plans = []
    for path, before, after, label in order:
        src, dst = (after, before) if REVERT else (before, after)
        if not src or not dst:
            print("BAD EDIT (an empty side cannot be found or undone): %s" % label); sys.exit(1)
        txt = read(path)
        n, m = txt.count(src), txt.count(dst)
        if src in dst: done = m >= 1
        elif dst in src: done = n == 0 and m >= 1
        else: done = n == 0 and m >= 1
        if done: plans.append((path, None, None, label, "already")); continue
        if n != 1:
            print("ANCHOR FAILED (%d source, %d result): %s\n  in %s" % (n, m, label, path)); sys.exit(1)
        plans.append((path, src, dst, label, "ok"))
    for path, src, dst, label, state in plans:
        if state == "already": print("  = %s" % label); continue
        if not APPLY: print("  \u00b7 %s" % label); continue
        write(path, read(path).replace(src, dst, 1))
        print("  %s %s" % ("<" if REVERT else ">", label))
    print("\n%s %d edit(s)" % (("reverted" if REVERT else "applied") if APPLY else "dry run \u2014", len(plans)))

run()
