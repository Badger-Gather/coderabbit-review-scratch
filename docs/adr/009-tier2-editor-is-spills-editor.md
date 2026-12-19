# ADR-009 — The Tier 2 editor is SPILL's editor, ported; the demonstration is retired

**Date:** 9 December 2026 · **Status:** Accepted (Nicholas's ruling, 9 December 2026, adopting the kit pattern investigation's fix step 2)

## Decision

The kit's Tier 2 front-end engine (`editing/edit-layer/`) is a port of Badger SPILL's production on-page editor — its floating pencil and menu, its panel, its Change This Text dialog, its All Text list, its conflict choice — carrying SPILL's words verbatim from SPILL's copy registry. What the port adapts is only what was SPILL's backend (its draft session, served field registry, and tracing), replaced by the kit contract's served field block and save channel (`editing/EDIT-LAYER-CONTRACT.md`). The kit still ships no backend (ADR-005 stands).

The editing demonstration (`editing/demo-editor/`, with `builder/templates/editor.html`) is retired: it is archived under `archive/demo-editor/`, and `editorDemo` is removed from the builder's vocabulary — the site-config schema no longer names it, and the schema's closed property set means a config that names it fails validation and builds nothing.

## Consequences

A kit-built site that adopts Tier 2 gets the editor the estate's editors already know, with the words they already read — no second, lesser editor to learn or to mistake for the real one. A demonstration can no longer be switched on as a site's editor. When SPILL's editor changes materially, the port is refreshed from SPILL deliberately, the same way the kit's spill theme keeps SPILL's geometry (the sites are the sources of truth; D3's kit-independence for SPILL itself is unchanged — the kit ports from SPILL, SPILL adopts nothing).
