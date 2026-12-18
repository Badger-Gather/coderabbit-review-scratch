import { ICONS } from "/shared/icons.mjs";

export function collectionSvg() {
  const glyph = (key, x, y, size, fill = 'none') => `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 24 24" overflow="visible"><path d="${ICONS[key].d}" fill="${fill}" vector-effect="non-scaling-stroke"/></svg>`;
  const blue = 'color-mix(in oklch, var(--c-primary, #7aaac6) 32%, var(--c-surface, #fff))';
  const pink = 'color-mix(in oklch, var(--c-accent, #e6a0ca) 35%, var(--c-surface, #fff))';
  const sage = 'color-mix(in oklch, var(--c-success, #256a46) 20%, var(--c-surface, #fff))';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 340 96" width="340" height="96" aria-hidden="true" focusable="false" style="display:block;width:100%;height:auto" fill="none" stroke="var(--c-ink, #2a374b)" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
  <g data-motion="reply-1">${glyph('quote', 0, 28, 58, blue)}</g>
  <g data-motion="reply-2">${glyph('quote', 27, 10, 60, pink)}</g>
  <g data-motion="reply-3">${glyph('quote', 59, 30, 58, sage)}</g>
  <path d="M120 48h12M126 42v12" vector-effect="non-scaling-stroke" stroke="var(--c-muted, #4a5568)"/>
  <g data-motion="resources">
    <circle cx="172" cy="48" r="28" fill="${pink}" vector-effect="non-scaling-stroke"/>
    ${glyph('compass', 155, 31, 34)}
  </g>
  <g data-motion="arrow">${glyph('arrow', 211, 31, 34)}</g>
  <g data-motion="mail">
    <circle cx="293" cy="48" r="33" fill="${blue}" vector-effect="non-scaling-stroke"/>
    ${glyph('mail', 268, 23, 50)}
  </g>
</svg>`;
}
