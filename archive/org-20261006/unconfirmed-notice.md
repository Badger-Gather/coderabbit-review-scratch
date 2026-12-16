# The Organizational Design's "not yet confirmed" notice — retired 6 October 2026

His amendment 12 (6 Oct 2026, §2.8, AM12-8): "Remove the notice "From the 12 Mar 2026 design, not yet confirmed against current
records. Only maintainers see this." and its indicator dots (archive the text)." This file is that archive: the two strings,
their edit keys, the code that drew them and the rules that styled them, exactly as they stood before the AM12-8 batch
removed them. The record they read — `design.confirmed`, kept by Admin › Org Chart's wizard ("N of the design's boxes confirmed
against current records") — is untouched: only its display on the chart is gone.

## The strings

| Key | Default text | Where it showed |
|---|---|---|
| `app:org:unconfirmed` | from the 12 Mar 2026 design, not yet confirmed | the accessible name of the grey dot on each unconfirmed box (maintainers only) |
| `app:org:unconfirmed-key` | From the 12 Mar 2026 design, not yet confirmed against current records. Only maintainers see this. | the line under the design, beside one dot |

## The code (repo/assets/js/app.js, orgDesignMapHTML)

```js
    var unconf = function (id) { if (!(admin && D.confirmed[id] !== true)) return ""; anyUnconf = true;
      return '<span class="org-unconf" role="img" aria-label="' + esc(edt("app:org:unconfirmed", "from the 12 Mar 2026 design, not yet confirmed")) + '"></span>'; };
// … each box ended with  + unconf(b.id) + "</button>"; the map held the placeholder "{{UNCONF}}" …
    return html.replace("{{UNCONF}}", anyUnconf ? '<p class="org-unconf-key"><span class="org-unconf" aria-hidden="true"></span>' + esc(edt("app:org:unconfirmed-key", "From the 12 Mar 2026 design, not yet confirmed against current records. Only maintainers see this.")) + "</p>" : "");
```

## The rules (repo/assets/css/intranet.css)

```css
.org-unconf{ position:absolute; top:6px; right:6px; width:10px; height:10px; border-radius:50%; background:var(--muted); box-shadow:0 0 0 2px var(--white); }
.org-unconf-key{ display:flex; align-items:center; gap:var(--s1); margin:var(--s2) 0 0; color:var(--muted); font-size:var(--fs-4); max-width:none; }
.org-unconf-key .org-unconf{ position:static; flex:none; }
```
