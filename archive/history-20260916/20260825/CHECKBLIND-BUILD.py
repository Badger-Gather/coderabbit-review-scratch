#!/usr/bin/env python3
"""
CHECKBLIND-BUILD.py — the browser tier of `npm run check` has been reporting "clean" while
crashing on its second instruction. This fixes the BLINDNESS first and the crash second.

Run from the package root:   python3 CHECKBLIND-BUILD.py [--check] [--revert] [--stage1] [--stage2]

  --stage1   only the blindness fix (ops/check.mjs + a tally in ops/browser_check.mjs)
  --stage2   only the crash fix (ops/browser_check.mjs sign-in, notice, password dialog)
  neither    both

WHY IN TWO STAGES. Green means nothing until it has been seen to go red. Stage 1 makes the
runner able to report the failure that is already there; the run after stage 1 MUST go red, and
if it does not, the fix does not work and stage 2 would hide that for ever. Only then stage 2.

THE BLINDNESS. ops/check.mjs's browser branch did:

    const bad = r.out.split("\\n").filter((l) => /^ FAIL/.test(l));
    line(bad.length === 0, "the pages render, …", bad.length ? … : "clean");

A crash emits no ` FAIL` line, so zero problems and zero output were indistinguishable. Every
other tier in the same file already demands evidence — the backend suites call tally(r.out) and
report "did not report a tally" when it is missing; the gate loop reads a findings count. Only
the browser branch inferred success from an absence, which is the exact rule CLAUDE.md states
("empty stdout means DID NOT RUN, never found nothing") applied to every check except the runner
itself. Reproduced 26 August on this tree and on a pristine extraction of the same package.

THE CRASH, and it is three faults deep — measured in a real browser, not read:
  1. ops/browser_check.mjs:107 asks for /^Sign in$/. The button's label is "Sign In", capital I,
     and the regex is case-sensitive, so the locator never resolves and the script dies with an
     uncaught TimeoutError before it has loaded a single page.
  2. A signed-in account that has not accepted the Privacy Notice is held on a blocking screen
     and NO address renders behind it. Fixing only the selector leaves every page assertion
     failing against that screen.
  3. `bootstrap` seeds must_change, so a password dialog then sits over everything and
     intercepts every click.
Fixing one of the three would have turned a silent crash into a noisy wrong answer.

Every edit asserts its anchor matches EXACTLY ONCE before anything is written. If any anchor has
moved, NOTHING is written and the script names the anchor that failed.
"""
import sys, os

ROOT = os.path.dirname(os.path.abspath(__file__))
CHK = os.path.join(ROOT, "ops/check.mjs")
BRW = os.path.join(ROOT, "ops/browser_check.mjs")
CHECK, REVERT = "--check" in sys.argv, "--revert" in sys.argv
S1 = "--stage1" in sys.argv
S2 = "--stage2" in sys.argv
if not S1 and not S2: S1 = S2 = True

edits = []
def edit(path, label, old, new): edits.append((path, label, old, new))

# ═══════════════════════════════════════════ STAGE 1 · the runner demands evidence
if S1:
    OLD_BRANCH = (
        '    const r = run("browser_check.mjs", env);\n'
        '    const bad = r.out.split("\\n").filter((l) => /^ FAIL/.test(l));\n'
        '    line(bad.length === 0, "the pages render, sign in, and say nothing about unknown actions",\n'
        '      bad.length ? `${bad.length} problem(s)` : "clean");\n'
        '    if (bad.length) console.log(bad.map((l) => "      " + l).join("\\n"));\n')
    NEW_BRANCH = (
        '    const r = run("browser_check.mjs", env);\n'
        '    /* DEMAND EVIDENCE THAT IT RAN, exactly as the backend suites above do. This branch\n'
        '       used to read `bad.length === 0` off the FAIL lines alone, so a crash — which emits\n'
        '       none — reported as "clean". It had been doing that since the sign-in button was\n'
        '       relabelled: the script died on its second instruction and every run since said the\n'
        '       pages rendered. A check that did not run reads exactly like a check that found\n'
        '       nothing, and that rule has to apply to the runner too. */\n'
        '    const t = tally(r.out);\n'
        '    const bad = r.out.split("\\n").filter((l) => /^ FAIL/.test(l));\n'
        '    if (!t) {\n'
        '      line(false, "the pages render, sign in, and say nothing about unknown actions",\n'
        '        r.ok ? "DID NOT RUN — no tally in its output" : "DID NOT RUN — it crashed");\n'
        '      console.log(r.out.split("\\n").filter(Boolean).slice(-6).map((l) => "      " + l).join("\\n"));\n'
        '    } else {\n'
        '      line(t.fail === 0, "the pages render, sign in, and say nothing about unknown actions",\n'
        '        t.fail ? `${t.pass} passed, ${t.fail} failed` : `${t.pass} passed, 0 failed`);\n'
        '      if (bad.length) console.log(bad.map((l) => "      " + l).join("\\n"));\n'
        '    }\n')
    edit(CHK, "check.mjs — the browser branch demands a tally instead of inferring from silence",
         OLD_BRANCH, NEW_BRANCH)

    # browser_check.mjs must therefore SAY it ran. Same sentence the suites print, so tally()
    # reads it with no second pattern.
    OLD_LINE = 'const line = (ok, s) => console.log(`${ok ? "  ok  " : " FAIL "} ${s}`);\n'
    NEW_LINE = ('/* The tally is what ops/check.mjs reads to know this ran at all. Without it a crash\n'
                '   and a clean pass produce the same silence — see CHECKBLIND-BUILD.py. */\n'
                'let bcPass = 0, bcFail = 0;\n'
                'const line = (ok, s) => { ok ? bcPass++ : bcFail++; '
                'console.log(`${ok ? "  ok  " : " FAIL "} ${s}`); };\n')
    edit(BRW, "browser_check.mjs — count what it asserts", OLD_LINE, NEW_LINE)

    OLD_TAIL = ('console.log(`\\n  actions the page called: '
                '${[...new Set(apiCalls.map((c) => c.action))].sort().join(", ")}`);\n'
                'console.log(`  screenshots in shots/\\n`);\n')
    NEW_TAIL = (OLD_TAIL +
                'console.log(`  ${bcPass} passed, ${bcFail} failed\\n`);\n')
    edit(BRW, "browser_check.mjs — print the tally", OLD_TAIL, NEW_TAIL)

# ═══════════════════════════════════════════ STAGE 2 · the three faults that stopped it running
if S2:
    OLD_SIGNIN = (
        'await page.getByRole("button", { name: /^Sign in$/ }).click();\n'
        'await page.waitForTimeout(6000);\n'
        'await page.screenshot({ path: path.join(SHOTS, "02-home.png") });\n')
    NEW_SIGNIN = (
        '/* "Sign In", capital I. This asked for /^Sign in$/ and the locator never resolved, so the\n'
        '   script died here with an uncaught TimeoutError — before one page had loaded — and\n'
        '   ops/check.mjs called that "clean" for as long as it has been wrong. */\n'
        'await page.getByRole("button", { name: /^Sign ?In$/i }).click();\n'
        'await page.waitForTimeout(6000);\n'
        '\n'
        '/* THE BLOCKING NOTICE. An account that has not accepted the Privacy Notice and Terms is\n'
        '   held on that screen and NO address renders behind it, so every assertion below would\n'
        '   have been measuring the notice. Accepted the way a person accepts it. */\n'
        'if (await page.getByRole("button", { name: /^I agree$/i }).count()) {\n'
        '  await page.locator(\'input[type="checkbox"]\').first().check();\n'
        '  await page.getByRole("button", { name: /^I agree$/i }).click();\n'
        '  await page.waitForTimeout(3000);\n'
        '}\n'
        '\n'
        '/* THE MUST-CHANGE-PASSWORD DIALOG. bootstrap seeds must_change, so a modal then sits over\n'
        '   every screen and intercepts every click. Closed rather than answered: answering it\n'
        '   would change the build account\'s password and make this run non-repeatable, which is\n'
        '   the whole reason the account is re-seeded at the top of this file. */\n'
        'await page.evaluate(() => {\n'
        '  document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch (e) {} });\n'
        '});\n'
        'await page.waitForTimeout(600);\n'
        'await page.screenshot({ path: path.join(SHOTS, "02-home.png") });\n')
    edit(BRW, "browser_check.mjs — sign in, accept the notice, dismiss the password dialog",
         OLD_SIGNIN, NEW_SIGNIN)

    # THE STALE ASSERTION THE DEAD CHECK WAS HIDING. With the crash fixed this fired at once:
    #   "3 Rows Read · 1 new · 0 changed · 1 unchanged · 1 refused"
    # The dry run renders correctly — the counts are all there and the refusal is named. What
    # is stale is the pattern: the copy was lowercased at some point and this assertion still
    # asks for /New|Changes|No change/ and /Refused/ with capitals. Nobody saw it because the
    # script died forty lines earlier. Made case-insensitive rather than rewritten, so it still
    # asserts the same two things: that counts render, and that a refusal is named.
    OLD_DRY = ('line(/New|Changes|No change/.test(dryRunText) && /Refused/.test(dryRunText),\n'
               '  /Refused/.test(dryRunText)\n')
    NEW_DRY = ('line(/new|changes?|no change/i.test(dryRunText) && /refused/i.test(dryRunText),\n'
               '  /refused/i.test(dryRunText)\n')
    edit(BRW, "browser_check.mjs — the dry-run assertion matches the copy as it now reads",
         OLD_DRY, NEW_DRY)


def run():
    files, problems = {}, []
    for path, label, old, new in edits:
        if path not in files:
            if not os.path.exists(path):
                problems.append("MISSING FILE  " + path); continue
            files[path] = open(path, encoding="utf-8").read()
        a, b = (new, old) if REVERT else (old, new)
        n = files[path].count(a)
        if n != 1:
            problems.append("ANCHOR x%d    %s\n              in %s"
                            % (n, label, os.path.relpath(path, ROOT)))
            continue
        files[path] = files[path].replace(a, b, 1)
    if problems:
        print("\n  NOTHING WAS WRITTEN. %d anchor(s) did not match exactly once:\n" % len(problems))
        for p in problems: print("    " + p)
        print("\n  Either this is already applied, or the source moved and this script is\n"
              "  editing something it does not understand. Re-read before forcing anything.\n")
        sys.exit(1)
    if CHECK:
        print("\n  All %d anchors match exactly once. Nothing written (--check).\n" % len(edits)); return
    for path, text in files.items():
        open(path, "w", encoding="utf-8").write(text)
        print("  wrote  " + os.path.relpath(path, ROOT))
    print("\n  %s.\n" % ("reverted" if REVERT else "applied"))

run()
