# 0006 — Assets are self-hosted; Connect runs no analytics

Status: accepted, standing (state verified 1 December 2026).

Fonts, scripts and assets are served from Connect's own origin — nothing loads
from a third-party CDN. Connect runs no analytics, session replay or keystroke
capture of any kind, so there is nothing of that kind to consent to.

Source: compliance-rules audit, 1 December 2026
(`~/workspace/COMPLIANCE-RULES-AUDIT-2026-12-01.md`), Rules 1 and 2 — Connect
verdict “Applies — satisfied” on both, with the file-level evidence.
