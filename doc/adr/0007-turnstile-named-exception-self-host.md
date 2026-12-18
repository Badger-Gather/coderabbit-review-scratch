# 0007 — The Cloudflare human check is a named exception to the self-host rule

Status: accepted, standing. Date of decision: 1 December 2026.

SPILL self-hosts its fonts, scripts and assets, with one deliberate exception: the
Cloudflare Turnstile script loaded by the anti-bot check on the submission and
sign-in forms. It stays as a named exception — removing it would weaken form
security, and SPILL keeps a non-CAPTCHA route for people the check blocks. SPILL
runs no analytics, session replay or keystroke capture.

Source: compliance-rules audit, 1 December 2026
(`~/workspace/COMPLIANCE-RULES-AUDIT-2026-12-01.md`), Rules 1–2 and Rulings —
“SPILL human check (Cloudflare): KEEP as a named exception to the self-host rule”.
