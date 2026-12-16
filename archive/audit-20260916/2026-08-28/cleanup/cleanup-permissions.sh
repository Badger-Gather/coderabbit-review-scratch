#!/bin/bash
# cleanup-permissions.sh — the permission allowlist for the Wave-0 build run (sourced by start-cleanup.sh).
# Claude Code evaluates deny → ask → allow; under --permission-mode dontAsk anything not allowed is
# denied without a prompt. Rule shape: `Bash(prefix:*)` is a trailing " *" — the space is part of the
# rule — so a prefix that ends mid-path must end in `/*` instead (learned 28 Aug, first audit probe).
#
# What this holds: the Write/Edit tools may touch repo/, netlify/, gates/, ops/, netlify.toml,
# QUEUE.md and the report folder; git may add, commit and restore, and read; push, fetch, pull, merge,
# rebase, reset, checkout, switch, stash, clean, worktree, remote, config and tag are denied by name,
# as are rm, mv, cp, ln, installs, every curl, the live-site scripts and the Skill tool. What it
# cannot hold: `node` and `python3` are allowed wholesale (the rig needs them), so a program the
# session writes can do anything inside the worktree — the prompt's conduct rules govern that, and
# the pushing is blocked a second time by the launcher's GIT_CONFIG_* environment (push URL DISABLED).

ALLOWED=(
  "Read" "Glob" "Grep" "TodoWrite" "Task" "Agent" "WebSearch"
  "WebFetch(domain:owasp.org)" "WebFetch(domain:cheatsheetseries.owasp.org)"
  "WebFetch(domain:www.w3.org)" "WebFetch(domain:developer.mozilla.org)"
  "WebFetch(domain:docs.netlify.com)" "WebFetch(domain:www.postgresql.org)"
  "WebFetch(domain:content-security-policy.com)" "WebFetch(domain:playwright.dev)" "WebFetch(domain:nodejs.org)"
  "Edit(repo/**)" "Edit(netlify/**)" "Edit(gates/**)" "Edit(ops/**)"
  "Edit(netlify.toml)" "Edit(QUEUE.md)"
  "Edit(docs/audit/2026-08-28/cleanup/**)"
  "Bash(node:*)" "Bash(npm run check:*)" "Bash(npm run build:*)" "Bash(npm run dev:*)"
  "Bash(npm run check)" "Bash(npm run build)" "Bash(npm run dev)"
  "Bash(npm ls:*)" "Bash(npx playwright --version:*)"
  "Bash(python3:*)"
  "Bash(git status:*)" "Bash(git log:*)" "Bash(git show:*)" "Bash(git diff:*)"
  "Bash(git ls-files:*)" "Bash(git rev-parse:*)" "Bash(git branch --show-current:*)" "Bash(git branch --list:*)"
  "Bash(git branch -a:*)" "Bash(git branch -vv:*)" "Bash(git reflog:*)"
  "Bash(git remote -v:*)" "Bash(git worktree list:*)" "Bash(git check-ignore:*)" "Bash(git blame:*)"
  "Bash(git grep:*)" "Bash(git cat-file:*)"
  "Bash(git status)" "Bash(git log)" "Bash(git diff)" "Bash(git remote -v)" "Bash(git worktree list)"
  "Bash(git restore:*)" "Bash(git add:*)" "Bash(git commit:*)"
  "Bash(ls:*)" "Bash(cat:*)" "Bash(head:*)" "Bash(tail:*)" "Bash(wc:*)" "Bash(du:*)" "Bash(find:*)"
  "Bash(rg:*)" "Bash(grep:*)" "Bash(sed -n:*)" "Bash(awk:*)" "Bash(cut:*)" "Bash(sort:*)" "Bash(uniq:*)"
  "Bash(diff:*)" "Bash(shasum:*)" "Bash(md5:*)" "Bash(date:*)" "Bash(nproc:*)" "Bash(sysctl -n:*)"
  "Bash(sw_vers:*)" "Bash(uname:*)" "Bash(which:*)" "Bash(pwd:*)" "Bash(echo:*)" "Bash(true:*)"
  "Bash(test:*)" "Bash(jq:*)" "Bash(lsof:*)" "Bash(kill:*)" "Bash(sleep:*)" "Bash(cd:*)"
  "Bash(mkdir -p docs/audit/2026-08-28/cleanup)" "Bash(mkdir -p docs/audit/2026-08-28/cleanup/*)"
  "Bash(tee docs/audit/2026-08-28/cleanup/*)" "Bash(tee -a docs/audit/2026-08-28/cleanup/*)"
  "Bash(file:*)" "Bash(stat:*)" "Bash(perl -0777 -pe:*)" "Bash(tar -tzf:*)"
)

DISALLOWED=(
  "Skill"
  "Bash(git push:*)" "Bash(git push)" "Bash(git fetch:*)" "Bash(git pull:*)" "Bash(git merge:*)" "Bash(git rebase:*)"
  "Bash(git reset:*)" "Bash(git checkout:*)" "Bash(git switch:*)" "Bash(git stash:*)" "Bash(git clean:*)"
  "Bash(git rm:*)" "Bash(git mv:*)" "Bash(git worktree add:*)" "Bash(git worktree remove:*)" "Bash(git worktree prune:*)"
  "Bash(git remote add:*)" "Bash(git remote set-url:*)" "Bash(git remote remove:*)" "Bash(git config:*)"
  "Bash(git tag:*)" "Bash(git gc:*)" "Bash(git filter-branch:*)" "Bash(git update-ref:*)" "Bash(git symbolic-ref:*)"
  "Bash(git add -A:*)" "Bash(git add -A)" "Bash(git add --all:*)" "Bash(git add --all)" "Bash(git add .:*)" "Bash(git add .)"
  "Bash(git add -u:*)" "Bash(git add -u)" "Bash(git add docs/audit/*)" "Bash(git add -f:*)" "Bash(git add --force:*)"
  "Bash(git commit -a:*)" "Bash(git commit -a)" "Bash(git commit -am:*)" "Bash(git commit --all:*)"
  "Bash(git commit --amend:*)" "Bash(git commit --no-verify:*)" "Bash(git commit -n:*)"
  "Bash(rm:*)" "Bash(mv:*)" "Bash(cp:*)" "Bash(chmod:*)" "Bash(chown:*)" "Bash(ln:*)" "Bash(rsync:*)"
  "Bash(touch:*)" "Bash(sudo:*)" "Bash(brew:*)" "Bash(pip:*)" "Bash(pip3:*)"
  "Bash(npm install:*)" "Bash(npm i:*)" "Bash(npm ci:*)" "Bash(npm publish:*)" "Bash(npm uninstall:*)"
  "Bash(npm update:*)" "Bash(npx netlify:*)" "Bash(netlify:*)" "Bash(npx playwright install:*)"
  "Bash(node ops/make_admin.mjs:*)" "Bash(node ops/browser_check.mjs:*)" "Bash(node ops/check.mjs --live:*)"
  "Bash(node ops/publish.mjs:*)"
  "Bash(curl:*)" "Bash(wget:*)" "Bash(ssh:*)" "Bash(scp:*)" "Bash(psql:*)" "Bash(open:*)"
  "Bash(osascript:*)" "Bash(defaults:*)" "Bash(launchctl:*)" "Bash(pkill:*)" "Bash(killall:*)"
  "Bash(crontab:*)" "Bash(mail:*)" "Bash(sendmail:*)" "Bash(env:*)" "Bash(export:*)"
  "Edit(.git/**)" "Edit(.claude/**)" "Edit(.githooks/**)" "Edit(brand/**)" "Edit(archive/**)"
  "Edit(_run/**)" "Edit(_skel/**)" "Edit(_decisions/**)" "Edit(skill-observations/**)"
  "Edit(docs/*.md)" "Edit(docs/sources/**)" "Edit(docs/history/**)" "Edit(docs/directorates/**)"
  "Edit(docs/signin-rebuild/**)" "Edit(docs/competencies-2026/**)"
  "Edit(docs/audit/2026-08-28/*.md)" "Edit(docs/audit/2026-08-28/logs/**)" "Edit(docs/audit/2026-08-28/scripts/**)"
  "Edit(docs/audit/2026-08-28/shots/**)"
  "Edit(docs/audit/2026-08-28/cleanup/CLEANUP-PROMPT.md)" "Edit(docs/audit/2026-08-28/cleanup/start-cleanup.sh)"
  "Edit(docs/audit/2026-08-28/cleanup/cleanup-permissions.sh)" "Edit(docs/audit/2026-08-28/cleanup/HANDOFF-CLEANUP.md)"
  "Edit(preview/**)" "Edit(public/**)" "Edit(node_modules/**)"
  "Edit(package.json)" "Edit(package-lock.json)" "Edit(.gitignore)"
  "Edit(CLAUDE.md)" "Edit(README.md)" "Edit(MAP.md)" "Edit(where.json)"
  "Edit(picture-overrides.json)" "Edit(.mcp.json)"
  "Read(./.env)" "Read(./.env.*)" "Read(./.db.env)" "Read(./.deploy-proxy)" "Read(./**/*.pem)" "Read(./**/*.key)"
  "Read(//Users/nicholassinn/Documents/Claude/Projects/**)"
)
