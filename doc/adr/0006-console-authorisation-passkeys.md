# 0006 — Central console authorisation: password sign-in, passkey step-up

Status: accepted, standing. Date of decision: 21 November 2026.

The per-admin Ed25519 signing keys are gone. A named admin's password sign-in
authorises the central console, and consequential acts additionally require a
passkey step-up bound to that act and its parameters — a verification spends for
exactly one act and cannot be replayed. The console holds a single centre signing
key server-side and signs an instruction only inside a passkey-verified request. An
instance pins the centre's one public key; an instance that pins none (UW–Madison's
position) keeps its channel closed.

Source: `docs/DECISIONS.md`, “Central console authorisation: passkeys replace the
admin signing keys · 21 November 2026”.
