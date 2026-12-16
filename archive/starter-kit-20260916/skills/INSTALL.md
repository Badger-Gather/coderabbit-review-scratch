# INSTALL — the design and copy skills, split into engine plus profile

Built 16 September 2026. **Every action below is yours, done by hand in the account's skill
settings.** Nothing a session runs writes to the account skill set.

**An action is done when its probe prints the done value.** Run the probe. Never tick a line
from memory.

Hashes are dated. A later rebuild of any skill here makes its line stale.

---

## Why this is a replacement and not an addition

`intranet-design`'s description overlaps `badger-intranet-design` at **0.54** on a token
measure, and `intranet-copy` overlaps `bss-intranet-copy` at **0.60**. Against every other
skill in the library both score **0.10 or below**.

That is the whole point and it is also the risk: these are the same skills, reorganised. Leaving
the old pair installed beside the new pair is the shadowing defect — two descriptions that both
plausibly match one request, one of which fires wrongly and silently. **Do the removals.**

Nothing is lost in the move. Both splits were diffed mechanically against their originals: every
hex value, token name, dated ruling, measured figure and quoted sentence was accounted for, and
the two clauses the diff flagged as compressed were restored verbatim.

---

# INSTALLS

## 1. intranet-design

Upload `skills/_archives/intranet-design.skill`

- archive sha256 (first 16): `1bca6e3fc42d8d14`
- SKILL.md sha256 (first 16): `0b8bbfa637eb2a56`
- engine 458 lines; `profiles/badger.md`, `profiles/badger-cases.md`, `profiles/_template.md`, and three org-neutral references

Probe:

```bash
find ~/.claude/skills -name SKILL.md -path '*intranet-design*' -exec sha256sum {} \; | cut -c1-16
```

Done when it prints `0b8bbfa637eb2a56`

## 2. intranet-copy

Upload `skills/_archives/intranet-copy.skill`

- archive sha256 (first 16): `ab15617188fb5d2f`
- SKILL.md sha256 (first 16): `9ad3d3d7d1519ebd`
- engine 357 lines; `profiles/badger.md`, `profiles/_template.md`, `references/round-trip.md`

Probe:

```bash
find ~/.claude/skills -name SKILL.md -path '*intranet-copy*' -exec sha256sum {} \; | cut -c1-16
```

Done when it prints `9ad3d3d7d1519ebd`

---

# REMOVALS

Do these **after** both installs above read done, and not before. Removing first leaves a session
with no design system and no interface voice at all.

## 3. badger-intranet-design

Delete it from the account's skill settings. Its content is now `intranet-design` plus
`profiles/badger.md` and `profiles/badger-cases.md`.

Probe:

```bash
find ~/.claude/skills -maxdepth 4 -type d -name 'badger-intranet-design' | wc -l
```

Done when it prints `0`

## 4. bss-intranet-copy

Delete it. Its content is now `intranet-copy` plus `profiles/badger.md`.

Probe:

```bash
find ~/.claude/skills -maxdepth 4 -type d -name 'bss-intranet-copy' | wc -l
```

Done when it prints `0`

---

# RUN EVERY PROBE AT ONCE

```bash
printf '%-26s %s\n' \
 'intranet-design'      "$(find ~/.claude/skills -name SKILL.md -path '*intranet-design*' -exec sha256sum {} \; | cut -c1-16 | head -1)" \
 'intranet-copy'        "$(find ~/.claude/skills -name SKILL.md -path '*intranet-copy*'   -exec sha256sum {} \; | cut -c1-16 | head -1)" \
 'badger-intranet-design' "$(find ~/.claude/skills -maxdepth 4 -type d -name 'badger-intranet-design' | wc -l | tr -d ' ')" \
 'bss-intranet-copy'      "$(find ~/.claude/skills -maxdepth 4 -type d -name 'bss-intranet-copy'      | wc -l | tr -d ' ')"
```

All four done reads:

```
intranet-design            0b8bbfa637eb2a56
intranet-copy              9ad3d3d7d1519ebd
badger-intranet-design     0
bss-intranet-copy          0
```

---

# AFTER

Update the standing routes in `skill-loop`'s `references/route.md`: the rows naming
`badger-intranet-design` and `bss-intranet-copy` will name skills that no longer exist, and a
route naming a missing skill **stops firing silently — nothing reports it.**

The replacements:

| The task touches | Load |
|---|---|
| Any string on the members' intranet | `intranet-copy` + its `profiles/badger.md` |
| Any intranet screen — card, form, dialog, list, filter, admin pane | `intranet-design` + its `profiles/badger.md` |
