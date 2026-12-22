// The paper's logo through the years. A season picks one with `Masthead` in its season.csv;
// without it, the paper runs under its usual nameplate. The louder themes always use their own.
import { el, svg, clear } from '../util/dom.js';

export const NAMEPLATES = ['capitals', 'shield', 'red top', 'blackletter'];

export function setNameplate(style) {
  if (!NAMEPLATES.includes(style)) return;
  const title = document.querySelector('.masthead__title');
  const word = (w, ...parts) => el('span', { class: `nameplate__${w.toLowerCase()}` }, ...(parts.length ? parts : [w]));
  title.classList.add('nameplate', `nameplate--${style.replace(' ', '-')}`);
  clear(title).append(...[
    style === 'shield' ? shield() : null,
    el('span', { class: 'nameplate__words' }, word('The'), ' ', word('Lansbury', 'Lansbu', el('span', { class: 'flip' }, 'r'), 'y'), ' ', word('Gazette')),
  ].filter(Boolean));
}

/** Quartered arms: L, a record, a graphic equaliser and G. */
function shield() {
  const edge = 'M4 4H116V74C116 106 88 126 60 138C32 126 4 106 4 74Z';
  return svg('svg', { class: 'nameplate__shield', viewBox: '0 0 120 142', 'aria-hidden': 'true', focusable: 'false' },
    svg('defs', null, svg('clipPath', { id: 'shield-edge' }, svg('path', { d: edge }))),
    svg('g', { 'clip-path': 'url(#shield-edge)' },
      svg('rect', { width: 60, height: 68, fill: '#12355b' }),
      svg('rect', { x: 60, width: 60, height: 68, fill: '#f2b632' }),
      svg('rect', { y: 68, width: 60, height: 74, fill: '#e4572e' }),
      svg('rect', { x: 60, y: 68, width: 60, height: 74, fill: '#1c7c74' }),
      svg('path', { d: 'M20 16H32V44H50V56H20Z', fill: '#fff' }),
      svg('circle', { cx: 88, cy: 37, r: 21, fill: '#12355b' }),
      svg('circle', { cx: 88, cy: 37, r: 14, fill: 'none', stroke: '#f2b632', 'stroke-width': 1.5 }),
      svg('circle', { cx: 88, cy: 37, r: 7, fill: '#fff' }),
      svg('circle', { cx: 88, cy: 37, r: 2, fill: '#12355b' }),
      [[21, 14], [30, 25], [39, 18], [48, 30]].map(([x, h]) => svg('rect', { x, y: 109 - h, width: 6, height: h, fill: '#fff' })),
      svg('path', { d: 'M96 84.5A14 14 0 1 0 98 97H87', fill: 'none', stroke: '#fff', 'stroke-width': 9 }),
      svg('path', { d: 'M60 0V142M0 68H120', stroke: '#fff', 'stroke-width': 3 })),
    svg('path', { d: edge, fill: 'none', stroke: 'currentColor', 'stroke-width': 6, 'stroke-linejoin': 'round' }));
}
