# What is and isn't covered by the licence

The MIT licence in `LICENSE` covers the **code**: `index.html`, `assets/css/`, `assets/js/`,
`scripts/`, and `tools/`. Another campus organisation is welcome to take the
framework and build their own site on it.

Everything below is excluded.

**Content** — the module JSON files in `modules/`, training material, job aids, guide text and
resource descriptions — is © Badger Supports, all rights reserved. Some of it transcribes
material written by individual members, and some of it transcribes wording published on
badgersupports.org; neither is ours to sublicense.

**Photographs** in `assets/img/photos/` show real people at real events. They are not licensed
for reuse. Do not copy them out of this repo.

**Illustrations** in `assets/img/` are UW-sourced assets used on an internal surface. Licensing
must be re-checked before any public reuse, by us or anyone else.

**University marks.** Nothing here grants any right in University of Wisconsin–Madison
trademarks, logos, or the Bucky Badger mark. None of those appear in this repo, and none should
be added.

**The organisation's own name is not one setting.** `CONFIG.ORG_NAME` in `assets/js/config.js` is
the one *variable* that holds it, and two places read that variable — both falling back to the
literal anyway. The name itself is written throughout the content, the copy, the checks and the
build. Count it before planning a rename: `grep -ro "Badger Supports" repo` gives the figure
inside the authored half alone, and `grep -ro "Badger Supports" repo netlify ops gates` gives the
whole package. Both were in the hundreds when this paragraph was written on 16 September 2026, and
both had risen that same day. *This said "The organisation's own name is set in one place,
`CONFIG.ORG_NAME`" until then — which is the sentence another organisation would have believed,
because it is in the licensing file, and it is the difference between a fork being an afternoon
and a fork being a project.*

**Third-party names** — Canva, Google, and the campus services named in the resource and link
lists — belong to their owners and appear here as references, not endorsements.

To reuse the content rather than the code, open an issue on this repository and ask. Requests go
to the Executive Board, not to an individual.
