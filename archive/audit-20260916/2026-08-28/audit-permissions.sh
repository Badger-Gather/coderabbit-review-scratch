#!/bin/bash
# audit-permissions.sh — the permission allowlist for the overnight read-only audit.
# Sourced by start.sh and resume.sh. Claude Code evaluates deny → ask → allow; under
# --permission-mode dontAsk anything not allowed is denied without a prompt.
#
# What this holds and what it cannot: the Write/Edit tools can touch only docs/audit/2026-08-28/
# (and not the prompt or these scripts); git push/commit, rm, mv, cp, installs, and every curl form
# but two — a HEAD and a GET of the live site — are denied by name; the Skill tool is denied so no
# account skill fires inside the run. `git restore` is allowed so a source file a calibration broke
# can be put back (a `>` redirect into repo/ is refused: redirect targets are checked against the Edit
# rules). `node` and `python3` are allowed wholesale because the rig needs them, and a program the
# session writes can open any file or URL; a URL prefix rule cannot stop a `-X POST` suffix either —
# inside the copy that is governed by the prompt's conduct rules and checked by git status at the end.
# WebFetch is not listed for the live site: its robots.txt says `Disallow: /` and WebFetch obeys it
# (measured 28 Aug 2026). The real package is protected by being a separate copy, not by this list.
#
# 28 Aug 08:10, after the first probe failed: `:*` is exactly a trailing ` *` — the space is part of the
# rule — so a prefix that ended mid-path (`mkdir -p docs/audit:*`, `tee docs/audit:*`, the two curl
# forms) never matched a command that continued with `/`. Those rules now end in `/*`, which the
# permissions doc allows at any position; the intent is unchanged.

ALLOWED=(
  "Read" "Glob" "Grep" "TodoWrite" "Task" "Agent" "WebSearch"
  "WebFetch(domain:owasp.org)" "WebFetch(domain:cheatsheetseries.owasp.org)"
  "WebFetch(domain:www.w3.org)" "WebFetch(domain:developer.mozilla.org)"
  "WebFetch(domain:docs.netlify.com)" "WebFetch(domain:www.postgresql.org)"
  "WebFetch(domain:playwright.dev)" "WebFetch(domain:nodejs.org)"
  "Edit(docs/audit/2026-08-28/**)"
  "Bash(node:*)" "Bash(npm run check:*)" "Bash(npm run build:*)" "Bash(npm run dev:*)"
  "Bash(npm ls:*)" "Bash(npx playwright --version:*)"
  "Bash(python3:*)"
  "Bash(curl -sI https://home.badgersupports.org/*)" "Bash(curl -s https://home.badgersupports.org/*)"
  "Bash(curl -sI https://home.badgersupports.org)" "Bash(curl -s https://home.badgersupports.org)"
  "Bash(git restore:*)"
  "Bash(git status:*)" "Bash(git log:*)" "Bash(git show:*)" "Bash(git diff:*)"
  "Bash(git ls-files:*)" "Bash(git rev-parse:*)" "Bash(git branch --show-current:*)" "Bash(git branch --list:*)"
  "Bash(git branch -a:*)" "Bash(git branch -vv:*)" "Bash(git reflog:*)"
  "Bash(git remote -v:*)" "Bash(git worktree list:*)" "Bash(git check-ignore:*)" "Bash(git blame:*)"
  "Bash(git grep:*)" "Bash(git cat-file:*)"
  "Bash(ls:*)" "Bash(cat:*)" "Bash(head:*)" "Bash(tail:*)" "Bash(wc:*)" "Bash(du:*)" "Bash(find:*)"
  "Bash(rg:*)" "Bash(grep:*)" "Bash(sed -n:*)" "Bash(awk:*)" "Bash(cut:*)" "Bash(sort:*)" "Bash(uniq:*)"
  "Bash(diff:*)" "Bash(shasum:*)" "Bash(md5:*)" "Bash(date:*)" "Bash(nproc:*)" "Bash(sysctl -n:*)"
  "Bash(sw_vers:*)" "Bash(uname:*)" "Bash(which:*)" "Bash(pwd:*)" "Bash(echo:*)" "Bash(true:*)"
  "Bash(test:*)" "Bash(jq:*)" "Bash(lsof:*)" "Bash(kill:*)" "Bash(sleep:*)" "Bash(cd:*)"
  "Bash(mkdir -p docs/audit/2026-08-28)" "Bash(mkdir -p docs/audit/2026-08-28/*)"
  "Bash(tee docs/audit/2026-08-28/*)" "Bash(tee -a docs/audit/2026-08-28/*)"
  "Bash(file:*)" "Bash(stat:*)" "Bash(perl -0777 -pe:*)" "Bash(tar -tzf:*)"
)

DISALLOWED=(
  "Skill"
  "Bash(git push:*)" "Bash(git commit:*)" "Bash(git add:*)" "Bash(git checkout:*)" "Bash(git switch:*)"
  "Bash(git reset:*)" "Bash(git stash:*)" "Bash(git clean:*)" "Bash(git rm:*)" "Bash(git mv:*)"
  "Bash(git rebase:*)" "Bash(git merge:*)" "Bash(git worktree add:*)" "Bash(git worktree remove:*)"
  "Bash(git worktree prune:*)" "Bash(git remote add:*)" "Bash(git remote set-url:*)" "Bash(git remote remove:*)"
  "Bash(git config:*)" "Bash(git fetch:*)" "Bash(git pull:*)" "Bash(git tag:*)" "Bash(git gc:*)"
  "Bash(rm:*)" "Bash(mv:*)" "Bash(cp:*)" "Bash(chmod:*)" "Bash(chown:*)" "Bash(ln:*)" "Bash(rsync:*)"
  "Bash(touch:*)" "Bash(sudo:*)" "Bash(brew:*)" "Bash(pip:*)" "Bash(pip3:*)"
  "Bash(npm install:*)" "Bash(npm i:*)" "Bash(npm ci:*)" "Bash(npm publish:*)" "Bash(npm uninstall:*)"
  "Bash(npm update:*)" "Bash(npx netlify:*)" "Bash(netlify:*)" "Bash(npx playwright install:*)"
  "Bash(node ops/make_admin.mjs:*)" "Bash(node ops/browser_check.mjs:*)" "Bash(node ops/check.mjs --live:*)"
  "Bash(node ops/publish.mjs:*)"
  "Bash(wget:*)" "Bash(ssh:*)" "Bash(scp:*)" "Bash(psql:*)" "Bash(open:*)"
  "Bash(osascript:*)" "Bash(defaults:*)" "Bash(launchctl:*)" "Bash(pkill:*)" "Bash(killall:*)"
  "Bash(crontab:*)" "Bash(mail:*)" "Bash(sendmail:*)" "Bash(env:*)"
  "Edit(repo/**)" "Edit(netlify/**)" "Edit(ops/**)" "Edit(gates/**)" "Edit(tools/**)"
  "Edit(preview/**)" "Edit(public/**)" "Edit(.git/**)" "Edit(.claude/**)" "Edit(.githooks/**)"
  "Edit(brand/**)" "Edit(archive/**)" "Edit(_run/**)" "Edit(_skel/**)" "Edit(_decisions/**)"
  "Edit(skill-observations/**)" "Edit(docs/*.md)" "Edit(docs/sources/**)" "Edit(docs/history/**)"
  "Edit(docs/directorates/**)" "Edit(docs/signin-rebuild/**)" "Edit(docs/competencies-2026/**)"
  "Edit(docs/audit/2026-08-28/OVERNIGHT-AUDIT-PROMPT.md)" "Edit(docs/audit/2026-08-28/start.sh)"
  "Edit(docs/audit/2026-08-28/resume.sh)" "Edit(docs/audit/2026-08-28/audit-permissions.sh)"
  "Edit(docs/audit/2026-08-28/HANDOFF-20260828.md)"
  "Edit(package.json)" "Edit(package-lock.json)" "Edit(netlify.toml)" "Edit(.gitignore)"
  "Edit(CLAUDE.md)" "Edit(README.md)" "Edit(QUEUE.md)" "Edit(MAP.md)" "Edit(where.json)"
  "Edit(picture-overrides.json)" "Edit(.mcp.json)"
  "Read(./.env)" "Read(./.env.*)" "Read(./.db.env)" "Read(./.deploy-proxy)" "Read(./**/*.pem)" "Read(./**/*.key)"
  "Read(//Users/nicholassinn/Documents/Claude/Projects/**)"
)
