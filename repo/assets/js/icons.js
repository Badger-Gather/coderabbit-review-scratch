/* Edit Layer — starter icon set (stroke-based, 24×24, currentColor).
 * Include BEFORE editor.js. Replace or extend per site; keep the same shape:
 *   window.EDIT_ICONS = { name: "<svg …>…</svg>", … }
 * Icons inherit text color, so the editor's color controls restyle them.
 */
window.EDIT_ICONS = (function () {
  function w(inner) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" ' +
      'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ' +
      'width="1em" height="1em" aria-hidden="true">' + inner + "</svg>";
  }
  var icons = {
    "arrow-right": w('<line x1="4" y1="12" x2="20" y2="12"/><polyline points="13 5 20 12 13 19"/>'),
    "arrow-left": w('<line x1="20" y1="12" x2="4" y2="12"/><polyline points="11 5 4 12 11 19"/>'),
    "arrow-up": w('<line x1="12" y1="20" x2="12" y2="4"/><polyline points="5 11 12 4 19 11"/>'),
    "arrow-down": w('<line x1="12" y1="4" x2="12" y2="20"/><polyline points="5 13 12 20 19 13"/>'),
    "check": w('<polyline points="4 13 9 18 20 6"/>'),
    "close": w('<line x1="5" y1="5" x2="19" y2="19"/><line x1="19" y1="5" x2="5" y2="19"/>'),
    "plus": w('<line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>'),
    "minus": w('<line x1="5" y1="12" x2="19" y2="12"/>'),
    "search": w('<circle cx="11" cy="11" r="7"/><line x1="16.5" y1="16.5" x2="21" y2="21"/>'),
    "mail": w('<rect x="3" y="5" width="18" height="14" rx="2"/><polyline points="3 7 12 13 21 7"/>'),
    "phone": w('<path d="M5 4h4l2 5-2.5 1.5a12 12 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>'),
    "map-pin": w('<path d="M12 21s-7-6.1-7-11a7 7 0 0 1 14 0c0 4.9-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>'),
    "calendar": w('<rect x="3" y="5" width="18" height="16" rx="2"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="8" y1="3" x2="8" y2="7"/><line x1="16" y1="3" x2="16" y2="7"/>'),
    "clock": w('<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 16 14"/>'),
    "user": w('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"/>'),
    "users": w('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.4 3-5 6.5-5s6.5 1.6 6.5 5"/><circle cx="17" cy="9" r="3"/><path d="M17.5 15.2c2.4.4 4 1.9 4 4.3"/>'),
    "heart": w('<path d="M12 20s-7.5-4.9-9.3-9A5.2 5.2 0 0 1 12 6.5 5.2 5.2 0 0 1 21.3 11c-1.8 4.1-9.3 9-9.3 9z"/>'),
    "star": w('<polygon points="12 3 14.9 9 21 9.7 16.5 14 17.8 20.5 12 17.3 6.2 20.5 7.5 14 3 9.7 9.1 9"/>'),
    "info": w('<circle cx="12" cy="12" r="9"/><line x1="12" y1="11" x2="12" y2="16"/><circle cx="12" cy="8" r="0.5"/>'),
    "alert": w('<path d="M12 3 22 20H2z"/><line x1="12" y1="9.5" x2="12" y2="14.5"/><circle cx="12" cy="17" r="0.5"/>'),
    "download": w('<line x1="12" y1="4" x2="12" y2="15"/><polyline points="6 10 12 16 18 10"/><path d="M4 20h16"/>'),
    "upload": w('<line x1="12" y1="16" x2="12" y2="5"/><polyline points="6 10 12 4 18 10"/><path d="M4 20h16"/>'),
    "external": w('<path d="M14 4h6v6"/><line x1="20" y1="4" x2="11" y2="13"/><path d="M19 14v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h5"/>'),
    "link": w('<path d="M9.5 14.5 14.5 9.5"/><path d="M7 17l-1.5 1.5a3.5 3.5 0 0 1-5-5L4 10"/><path d="M17 7l1.5-1.5a3.5 3.5 0 0 1 5 5L20 14" transform="translate(-2 2)"/>'),
    "edit": w('<path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z"/><line x1="13.5" y1="7.5" x2="16.5" y2="10.5"/>'),
    "settings": w('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1"/>'),
    "home": w('<path d="M3 11 12 3l9 8"/><path d="M5 10v10h14V10"/>'),
    "chat": w('<path d="M21 12a8 8 0 0 1-8 8H4l2-3a8 8 0 1 1 15-5z"/>'),
    "doc": w('<path d="M6 2h8l4 4v16H6z"/><polyline points="14 2 14 6 18 6"/><line x1="9" y1="12" x2="15" y2="12"/><line x1="9" y1="16" x2="15" y2="16"/>'),
    "lightbulb": w('<path d="M8 15a6 6 0 1 1 8 0c-1 .9-1.5 1.8-1.5 3h-5c0-1.2-.5-2.1-1.5-3z"/><line x1="9.5" y1="21" x2="14.5" y2="21"/>')
  };
  Object.keys(icons).forEach(function (key) { icons[key] = icons[key].replace("<svg ", '<svg data-im-key="editor:' + key + '" '); });
  if (window.BSI && window.BSI.iconMotion) window.BSI.iconMotion.registerCatalog("editor", icons);
  return icons;
})();
