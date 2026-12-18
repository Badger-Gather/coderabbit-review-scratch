# 0004 — The Website & Email editor has no drafts: Publish goes straight to live

Status: accepted, standing. Date of decision: 21 November 2026.

The shared editor toolbar keeps one action, labelled Publish. There is no Save, no
Save Draft and no draft state: a publishing save puts the change live, the status
line shows the live version only, and the server refuses a draft save. Drafts stored
before this ruling were neither deleted nor published; they stay in
`content_drafts`, and no screen, preview, validation or comparison can reach them.

Source: `docs/DECISIONS.md`, “Website & Email editor: no drafts — changes go right
to live · 21 November 2026” and “Website & Email editor: the stored draft is out of
reach everywhere · 21 November 2026”.
