# Tier 2 edit layer — contract

The kit ships the front-end engine (`edit-layer/edit-layer.js` + `.css`) and this contract. The site supplies the backend. A Tier 2 site is not live until every clause below is met by its backend.

## Markup

- Editable elements carry `data-edit-key="<unique key>"` (uniqueness enforced by `check-edit-keys.mjs`).
- The backend serves editing pages with `<html data-editing="on">` **only** to a signed-in user holding the site's editor permission. Everyone else receives the plain page; the engine script is inert without the flag.
- The save endpoint is named by `<html data-edit-endpoint="/…">`. No endpoint is ever hardcoded in the engine.

## Behaviour

- Clicking an editable element (in editing mode) opens an inline editor pre-filled with the current text. Save publishes immediately — there is no draft state (standing rule).
- A save posts `{ key, value, baseVersion }`. The backend rejects a stale `baseVersion` (someone else saved first) with a conflict response; the engine shows the conflict and the current live text — it never overwrites silently.
- Every save is audit-logged by the backend: who, when, key, old value, new value. The log is who/when only — no "why" prompt gates a save (standing rule).
- Versions: the backend keeps the previous values per key with restore. Restore is itself a save (logged, versioned).
- Placeholders in a value are information, never a gate: a value missing a placeholder still saves.

## The boundary (non-negotiable)

- The endpoint accepts text values for registered keys only. It cannot change permissions, feature switches, payment or invoice logic, approval states, or any code.
- Authorisation is checked server-side on every save. The front-end flag is a display convenience, never the control.
- Editor roles are permission-filtered: an editor sees editing affordances only for keys their role may edit; publishing legal documents is a separately held permission, confirmed at save time.
