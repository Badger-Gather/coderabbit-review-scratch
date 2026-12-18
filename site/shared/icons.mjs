/* The icon set editors choose from. Original line icons drawn for SPILL on a 24-unit grid,
 * stroked in currentColor so they follow the theme. Keys are stable identifiers; labels are what
 * the editor shows. */

export const ICONS = {
  lock: { label: "Lock", d: "M7 11V8a5 5 0 0 1 10 0v3 M5.5 11h13a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19.5v-7A1.5 1.5 0 0 1 5.5 11z M12 15v2.5" },
  quote: { label: "Speech bubble", d: "M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4h0A2.5 2.5 0 0 1 4 13.5z M8.5 8.5h7 M8.5 11.5h4.5" },
  compass: { label: "Signpost", d: "M12 2v20 M12 4h6.5l2 2.5-2 2.5H12 M12 11H5.5l-2 2.5 2 2.5H12 M9 22h6" },
  hand: { label: "Heart in hand", d: "M3 15.5l3.5-1.5c1-.4 2.1-.3 3 .3l2.2 1.4h3.3a1.5 1.5 0 0 1 0 3H11 M3 21l3-1.5 5 1.2c.9.2 1.8 0 2.6-.4l6.2-3.6a1.6 1.6 0 0 0-1.6-2.8l-3.7 2 M12.5 10.5S8.5 8 8.5 5.6A2.1 2.1 0 0 1 12.5 4.6a2.1 2.1 0 0 1 4 1C16.5 8 12.5 10.5 12.5 10.5z" },
  info: { label: "Information", d: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 11v5.5 M12 7.6v.1" },
  mail: { label: "Envelope", d: "M4.5 5.5h15A1.5 1.5 0 0 1 21 7v10a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17V7a1.5 1.5 0 0 1 1.5-1.5z M3.5 7l8.5 6 8.5-6" },
  phone: { label: "Phone", d: "M6.6 3.5h2.2l1.5 4-2 1.3a11 11 0 0 0 6.9 6.9l1.3-2 4 1.5v2.2a2 2 0 0 1-2.2 2A16 16 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2z" },
  heart: { label: "Heart", d: "M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10C19.5 15.4 12 20 12 20z" },
  star: { label: "Star", d: "M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z" },
  book: { label: "Book", d: "M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" },
  users: { label: "People", d: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z M2.5 20a6.5 6.5 0 0 1 13 0 M16 4.3a3.5 3.5 0 0 1 0 6.4 M18 14.3a6.5 6.5 0 0 1 3.5 5.7" },
  check: { label: "Check", d: "M5 12.5l4.5 4.5L19 7.5" },
  alert: { label: "Alert", d: "M12 3.5l9.5 16.5h-19z M12 10v4.5 M12 17.4v.1" },
  clock: { label: "Clock", d: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 7v5.5l3.5 2" },
  close: { label: "Close", d: "M6 6l12 12 M18 6L6 18" },
  chevron: { label: "Chevron", d: "M9 6l6 6-6 6" },
  chevronDown: { label: "Chevron down", d: "M6 9l6 6 6-6" },
  chevronUp: { label: "Chevron up", d: "M6 15l6-6 6 6" },
  user: { label: "Person", d: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4.5 21a7.5 7.5 0 0 1 15 0" },
  key: { label: "Key", d: "M14.5 9.5a4.5 4.5 0 1 1-1.3-3.2 M13.2 6.3L21 14v3h-3v2h-2.5v-2.5l-3.7-3.7" },
  external: { label: "External link", d: "M14 4h6v6 M20 4l-9 9 M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10" },
  send: { label: "Send arrow", d: "M12 19.5V5 M5.5 11.5L12 5l6.5 6.5" },
  upload: { label: "Arrow up from a line", d: "M12 15.5V4 M6.5 9.5L12 4l5.5 5.5 M5 20h14" },
  download: { label: "Arrow down to a line", d: "M12 4v11.5 M6.5 10L12 15.5 17.5 10 M5 20h14" },
  shield: { label: "Shield with a tick", d: "M12 3l7 3v5.5c0 4.3-2.9 7.9-7 9.5-4.1-1.6-7-5.2-7-9.5V6l7-3z M9.4 12.2l1.9 1.9 3.5-3.9" },
  back: { label: "Back arrow", d: "M19 12H5.5 M11 6l-6 6 6 6" },
  arrow: { label: "Forward arrow", d: "M5 12h13.5 M13 6l6 6-6 6" },
  sparkle: { label: "Sparkle", d: "M12 3v4 M12 17v4 M3 12h4 M17 12h4 M6 6l2.5 2.5 M15.5 15.5L18 18 M18 6l-2.5 2.5 M8.5 15.5L6 18" },
  calendar: { label: "Calendar", d: "M5.5 5h13A1.5 1.5 0 0 1 20 6.5v12a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-12A1.5 1.5 0 0 1 5.5 5z M4 10h16 M8.5 3v4 M15.5 3v4" },
  clipboard: { label: "Clipboard with a tick", d: "M9 3.5h6v3H9z M9 5H7a1.5 1.5 0 0 0-1.5 1.5v13A1.5 1.5 0 0 0 7 21h10a1.5 1.5 0 0 0 1.5-1.5v-13A1.5 1.5 0 0 0 17 5h-2 M9 13l2 2 4-4.5" },
  copy: { label: "Two sheets", d: "M10.5 9h8A1.5 1.5 0 0 1 20 10.5v8A1.5 1.5 0 0 1 18.5 20h-8A1.5 1.5 0 0 1 9 18.5v-8A1.5 1.5 0 0 1 10.5 9z M15 5.5A1.5 1.5 0 0 0 13.5 4h-8A1.5 1.5 0 0 0 4 5.5v8A1.5 1.5 0 0 0 5.5 15H9" },
  pencil: { label: "Pencil", d: "M15.5 4.5l4 4L9 19H5v-4z M13 7l4 4" },
  eye: { label: "Eye", d: "M2.5 12c1-2 4.5-6.5 9.5-6.5s8.5 4.5 9.5 6.5c-1 2-4.5 6.5-9.5 6.5S3.5 14 2.5 12z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" },
  search: { label: "Magnifying glass", d: "M10.5 17.5a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M15.5 15.5L21 21" },
  bell: { label: "Bell", d: "M6 16.5V11a6 6 0 0 1 12 0v5.5l1.6 2H4.4z M10 21h4" },
  sun: { label: "Sun", d: "M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9z M12 2.5v2 M12 19.5v2 M2.5 12h2 M19.5 12h2 M5.3 5.3l1.4 1.4 M17.3 17.3l1.4 1.4 M18.7 5.3l-1.4 1.4 M6.7 17.3l-1.4 1.4" },
  inbox: { label: "Tray", d: "M3.5 13.5l2.6-7.4A1.5 1.5 0 0 1 7.5 5h9a1.5 1.5 0 0 1 1.4 1l2.6 7.5v5a1.5 1.5 0 0 1-1.5 1.5h-14a1.5 1.5 0 0 1-1.5-1.5z M3.5 13.5H8l1.5 2.5h5l1.5-2.5h4.5" },
  menu: { label: "Three lines", d: "M4 7h16 M4 12h16 M4 17h16" },
  grid: { label: "Four squares", d: "M4.5 4.5h6v6h-6z M13.5 4.5h6v6h-6z M4.5 13.5h6v6h-6z M13.5 13.5h6v6h-6z" },
  gear: { label: "Gear", d: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" },
  sliders: { label: "Sliders", d: "M4 7h9 M17 7h3 M15 5v4 M4 17h3 M11 17h9 M9 15v4" },
  logout: { label: "Door with an arrow", d: "M9.5 20H6a1.5 1.5 0 0 1-1.5-1.5v-13A1.5 1.5 0 0 1 6 4h3.5 M15 8l4 4-4 4 M19 12H9.5" },
  help: { label: "Question mark", d: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M9.5 9.4a2.6 2.6 0 0 1 5 .9c0 1.7-2.5 2.2-2.5 3.9 M12 17.2v.1" },
  globe: { label: "Globe", d: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M3 12h18 M12 3c2.4 2.5 3.5 5.5 3.5 9s-1.1 6.5-3.5 9c-2.4-2.5-3.5-5.5-3.5-9S9.6 5.5 12 3z" },
  pulse: { label: "Pulse line", d: "M3 12h4l2.5-6 5 12 2.5-6h4" },
  flask: { label: "Flask", d: "M9.5 3.5h5 M10.5 3.5v6L5 18.3a1.5 1.5 0 0 0 1.3 2.2h11.4a1.5 1.5 0 0 0 1.3-2.2L13.5 9.5v-6 M7.4 14.5h9.2" },
  flag: { label: "Flag", d: "M5.5 21V4 M5.5 4.5h11.5l-2.2 4 2.2 4H5.5" },
  refresh: { label: "Circular arrow", d: "M20 12a8 8 0 1 1-2.4-5.7 M20 4.5v4.5h-4.5" },
  dots: { label: "Three dots", d: "M5.5 12h.1 M12 12h.1 M18.5 12h.1" },
  connect: { label: "Two links of a chain", d: "M10.5 13.5a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1.2 1.2 M13.5 10.5a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2" },
  // A Japanese glass milk bottle, the one in the logo: a paper cap with its pull tab, a short neck, round shoulders and the
  // milk inside (the owner, 19 October 2026: "the milk jug … doesn't look anything like the SPILL milk jug, that is more
  // japanese inspired"). The key stays "jug": pages and saved choices name it.
  // Redrawn 13 November 2026 for its one small job: at the 22px login size the cap pull tab, the wavy milk line and the
  // small dash were 1-2px features and read as noise, so the tab and dash are gone and the milk line is straight.
  // Cap, neck, shoulders and body outline are unchanged.
  jug: { label: "Milk bottle", d: "M8.2 2h7.6a.9.9 0 0 1 .9.9v.9a.9.9 0 0 1-.9.9H8.2a.9.9 0 0 1-.9-.9v-.9a.9.9 0 0 1 .9-.9z M9.3 4.7v1.8C9.3 8 6.5 8.6 6.5 11v8.5A2 2 0 0 0 8.5 21.5h7a2 2 0 0 0 2-2V11c0-2.4-2.8-3-2.8-4.5V4.7 M6.5 14.5h11" },
  eyeoff: { label: "Eye, crossed out", d: "M3 3l18 18 M10.6 5.6A9.7 9.7 0 0 1 12 5.5c5 0 8.5 4.5 9.5 6.5a14 14 0 0 1-2.6 3.4 M6.4 7.2A14.5 14.5 0 0 0 2.5 12c1 2 4.5 6.5 9.5 6.5a9.4 9.4 0 0 0 4.6-1.2 M9.9 9.9a3 3 0 0 0 4.2 4.2" },
};

export const ICON_KEYS = Object.keys(ICONS);

/* Icon-weight pairing (Q-1299, 12 December 2026): the default stroke below (1.9) is the pairing
 * for regular (400) text. Beside bold (700) text the stroke is 2.2 — the pairing rule is written
 * in the CSS it governs (site/assets/css/base.css › icon-weight pairing), which raises the stroke
 * in bold contexts; call sites beside bold text may also pass 2.2 explicitly, as several do. */
export function iconSvg(key, { size = 24, title = "", strokeWidth = 1.9 } = {}) {
  const name = ICONS[key] ? key : "info";
  const icon = ICONS[name];
  const a11y = title ? `role="img" aria-label="${String(title).replace(/"/g, "&quot;")}"` : `aria-hidden="true" focusable="false"`;
  const paths = icon.d.split(" M").map((seg, i) => (i ? "M" + seg : seg));
  // data-i: which icon, so a press can move it in its own way (lib/dom.js, base.css › icon presses).
  return `<svg data-i="${name}" ${a11y} width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${paths.map((p) => `<path d="${p}"/>`).join("")}</svg>`;
}
