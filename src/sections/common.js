// Small building blocks shared by the sections.
import { el, svg } from '../util/dom.js';
import { SPRITES, PIXELS } from '../data/sprites.js';
import { colourVar } from '../theme/colours.js';

export function sectionShell({ id, kicker, title, standfirst }) {
  const headingId = `${id}-title`;
  const body = el('div', { class: 'section__body' });
  const node = el('section', { class: 'section', id, 'aria-labelledby': headingId },
    el('p', { class: 'kicker' }, kicker),
    el('h2', { class: 'section__title', id: headingId }, title),
    standfirst ? el('p', { class: 'standfirst' }, standfirst) : null,
    body);
  return { node, body };
}

/** Coloured dot + display name. */
export function playerTag(model, player, { tag = 'span', className = 'who' } = {}) {
  return el(tag, { class: className },
    el('span', { class: 'swatch', style: `color: ${colourVar(model, player)}`, 'aria-hidden': 'true' }),
    el('span', { class: 'name' }, model.displayName(player)));
}

export function spotifyLink(url, label = 'Spotify') {
  if (!url) return null;
  return el('a', { class: 'spotify', href: url, target: '_blank', rel: 'noopener noreferrer' },
    label, el('span', { class: 'visually-hidden' }, ' (opens in a new tab)'));
}

/** "Track — Artist" with round and a Spotify link. */
export function songRef(model, s, { showSubmitter = false, showRound = true } = {}) {
  const meta = [];
  if (showRound) meta.push(el('a', { href: `#rounds/${s.round}` }, `Round ${s.round}`), s.theme ? ` · ${s.theme}` : '');
  if (showSubmitter) meta.push(meta.length ? ' · ' : '', model.displayName(s.submitter));
  return el('span', { class: 'song-ref' },
    el('span', { class: 't' }, s.track), ' — ', s.artist, ' ',
    spotifyLink(s.spotifyLink),
    meta.length ? el('span', { class: 'meta' }, meta) : null);
}

export function setHash(hash) {
  const next = `#${hash}`;
  if (location.hash !== next) history.replaceState(null, '', next);
}

/** "Angela Lansbury Character Synchronicity": the screen role that goes with an archetype. */
export function synchronicity(role) {
  if (!role) return null;
  return el('div', { class: 'synchro' },
    el('p', { class: 'synchro__label' }, 'Angela Lansbury Character Synchronicity'),
    el('p', { class: 'synchro__role' }, el('strong', null, role.character), ', ', el('cite', null, role.title), ` (${role.year})`),
    el('p', { class: 'synchro__why' }, role.why));
}

/** An archetype's pixel sprite in a game-inventory tile. Decorative: the name is always beside it. */
export function sprite(key) {
  const rows = SPRITES[key];
  if (!rows) return null;
  // One path per colour, one box per horizontal run, so there are no seams between pixels.
  const paths = new Map();
  rows.forEach((row, y) => {
    for (const run of row.matchAll(/([^.])\1*/g)) {
      const n = run[0].length;
      paths.set(run[1], `${paths.get(run[1]) || ''}M${run.index} ${y}h${n}v1h-${n}z`);
    }
  });
  return el('span', { class: 'sprite', 'aria-hidden': 'true' },
    svg('svg', { viewBox: '0 0 16 16', 'shape-rendering': 'crispEdges', focusable: 'false' },
      [...paths].map(([c, d]) => svg('path', { d, fill: PIXELS[c] }))));
}
