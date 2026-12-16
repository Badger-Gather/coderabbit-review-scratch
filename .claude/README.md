# `.claude/` — what is here and why

Written in Phase 1, 29 July 2026. **Every claim below was verified against Claude Code 2.1.220
running in the Cowork container, not against the version installed on Nicholas's laptop.**
Re-check anything that behaves differently there.

| File | What it does |
|---|---|
| `settings.json` | Permission allowlist. Its counts: `node -e "const p=require('./.claude/settings.json').permissions;for(const k of ['allow','ask','deny'])console.log(k,(p[k]||[]).length)"` |
| `rules/gates.md` | Gate-authoring rules. `paths: ["gates/**"]` — loads only when a gate file is open. |
| `rules/state-docs.md` | State-document rules. Loads only for `BUILD-STATE.md`, `TRANSFER.md`, `docs/**`. |
| *(no `skills/` folder)* | Skills load from the account (claude.ai → Customize → Skills), never from this folder. The 18-skill folder this row once described was moved out on 26 August 2026. |

## Three things that were verified by running them, not by reading docs

**1. The workspace must be trusted before ANY `permissions.allow` entry does anything.**
Until it is, the CLI prints `Ignoring <n> permissions.allow entries … this workspace has not been
trusted` and prompts for everything anyway. **Open Claude Code interactively in this folder once
and accept the trust dialog.** The non-interactive equivalent is
`projects["<absolute path to this folder>"].hasTrustDialogAccepted: true` in `~/.claude.json` —
confirmed to clear the warning and activate the list.

**2. `Write(path)` permission rules are silently dead.** Only `Edit(path)` rules are matched by
file permission checks, and `Edit` covers every file-editing tool. Five `Write(...)` entries were
written here and removed after the CLI reported them as unmatched. If you add a file rule, use
`Edit(...)`.

**3. `paths:` is the correct rules frontmatter key**, stored internally as `globs`, matched with
`ignore`-package semantics against paths relative to the project root. A rules file with no
`paths:` loads unconditionally; one with `paths:` loads only when a matching file is touched.
`.claude/CLAUDE.md` is also read alongside the root `CLAUDE.md`.

## `.mcp.json` is deliberately empty

**The intranet build needs no MCP server.** Every step is local: node, python3, Playwright, git.
Drive / Gmail / Calendar are for Nicholas's advisor work, not for this build, and pulling them in
here would add an auth surface the build never uses.

The file exists rather than being absent so the decision is visible and there is somewhere to add
one. If a later phase needs a server, add it at **project** scope so it lands here rather than in
`~/.claude.json` on one machine: `claude mcp add <name> --scope project -- <command>`
(scopes are `local`, `user`, `project` — verified on 2.1.220).

## Skills: what was ported, and the honest limit

18 skills, copied as `SKILL.md` folders with their support files. **Verified live** that the CLI
lists them at project scope. Phase 7 packages them as a plugin, which is the only artifact
documented as working fully in both Claude Code and Cowork.

**Not ported: `pptx`, `xlsx`, `docx`, `pdf`.** They are Cowork/claude.ai only. What this build
actually does with documents:

- **pptx — read only.** The author's compliance deck in `docs/sources/` is the content authority.
  Transcription already happened (Phase 9b) and `repo/scripts/transcribe_deck.py`,
  `extract_deck.py` and `diff_deck.py` do it with `python-pptx` directly.
- **xlsx — write, but not per phase.** `Intranet_Copy.xlsx` was a one-off export;
  `repo/scripts/export_copy.py` and `import_resources.py` use `openpyxl` directly. The
  "export re-runs per phase" rule has been dead since 28 July.
- **pdf — read only**, for recovering highlight colours from a deck export.
- **docx — not used by this build at all.**

**Conclusion: the missing document skills do not block anything.** Every document path this build
uses is already a committed python script against a library that pip installs on any machine. The
skills were guidance, not capability. Recorded here so it is not rediscovered mid-phase.
