// Small building blocks shared by the sections.
import { el, svg } from '../util/dom.js';
import { SPRITES, PIXELS, MICROPHONE } from '../data/sprites.js';
import { drawBadge, drawMedal } from '../data/badges.js';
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

/** A round's address and name. The all-time page supplies its own, because its rounds are in different seasons. */
export const roundHref = (model, e) => (model.roundHref ? model.roundHref(e) : `#rounds/${e.round}`);
export const roundName = (model, e) => (model.roundHref ? `${e.season} round ${e.round}` : `Round ${e.round}`);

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

/** Pixel rows as SVG: one path per colour, one box per horizontal run, so there are no seams between pixels. */
function pixelArt(rows) {
  const paths = new Map();
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length;) {
      const colour = row[x];
      let n = 1;
      while (row[x + n] === colour && x + n < row.length) n += 1;
      if (colour) paths.set(colour, `${paths.get(colour) || ''}M${x} ${y}h${n}v1h-${n}z`);
      x += n;
    }
  });
  return svg('svg', { viewBox: `0 0 ${rows[0].length} ${rows.length}`, 'shape-rendering': 'crispEdges', focusable: 'false' },
    [...paths].map(([fill, d]) => svg('path', { d, fill })));
}

/** Rows of colour letters from sprites.js as SVG. `extra` adds letters, or changes them. */
export const pixels = (rows, extra = {}) => pixelArt(rows.map((r) => [...r].map((c) => extra[c] || PIXELS[c])));

/** A gold, silver or bronze medal for places 1 to 3. */
export const medal = (place) => el('span', { class: 'podium__medal' }, pixelArt(drawMedal(place)));

/** An archetype's pixel sprite in a game-inventory tile. Decorative: the name is always beside it. */
export function sprite(key) {
  const rows = SPRITES[key];
  return rows ? el('span', { class: 'sprite', 'aria-hidden': 'true' }, pixels(rows)) : null;
}

/** The commentator's microphone, to go before a heading. Decorative. */
export const microphone = () => el('span', { class: 'microphone', 'aria-hidden': 'true' }, pixels(MICROPHONE, { '#': 'currentColor' }));

/** An award's pixel badge. Decorative too. */
export function badge(key) {
  const rows = drawBadge(key);
  return rows ? el('span', { class: 'award__badge', 'aria-hidden': 'true' }, pixelArt(rows)) : null;
}

/** Turn the masthead into a special edition: a tint for its `kind`, and a block above the title. */
export function mastheadBlock(kind, label, years) {
  const masthead = document.getElementById('top');
  masthead.classList.add(`masthead--${kind}`);
  masthead.querySelector('.masthead__title').before(el('p', { class: 'edition-block' },
    el('span', null, label), ' ', el('span', { class: 'edition-block__year' }, years)));
}
