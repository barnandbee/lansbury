// Searching For Clues: a pixel Cluedo board at the bottom of the Lair.
import { el } from '../util/dom.js';
import { num, plural } from '../util/format.js';
import { CARDS, findClues, accuse } from '../data/clues.js';
import { CLUE_SPRITES, OUTLINE } from '../data/clue-sprites.js';
import { pixels, playerTag, roundHref, roundName, spotifyLink } from './common.js';

const SHOWN = 5; // exhibits before the rest are folded away
const joinAnd = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const picture = (key) => el('span', { class: 'clue-art', 'aria-hidden': 'true' }, pixels(key === 'black' ? OUTLINE : CLUE_SPRITES[key]));
const LABEL = { suspect: 'Suspect', room: 'Room', weapon: 'Weapon' };

/** `cases` (all-time only) is [{ season, submissions }], for one accusation a year. */
export function renderClues(model, { submissions = model.submissions, cases = [] } = {}) {
  const found = findClues(submissions);
  const { counts, accusation } = found;

  const tile = (c) => {
    const n = counts.get(c.key);
    return el('li', { class: `clue-tile clue-tile--${c.kind}${n ? ' is-found' : ''}`, style: c.kind === 'suspect' || c.kind === 'weapon' ? null : `grid-area: ${c.key}` },
      picture(c.key),
      el('span', { class: 'clue-tile__name' }, c.name),
      el('span', { class: 'clue-tile__count' }, n ? plural(n, 'clue') : c.kind === 'victim' ? 'The victim' : 'No clues'));
  };
  const tiles = (...kinds) => CARDS.filter((c) => kinds.includes(c.kind)).map(tile);

  const envelope = el('div', { class: 'clue-verdict' },
    el('ul', { class: 'clue-verdict__cards', 'aria-hidden': 'true' }, ['suspect', 'room', 'weapon'].map((kind) => {
      const d = accusation[kind];
      return el('li', { class: `clue-card${d.cards.length ? '' : ' is-blank'}` },
        el('span', { class: 'clue-card__kind' }, LABEL[kind]),
        el('span', { class: 'clue-card__art' }, d.cards.length ? d.cards.slice(0, 4).map((c) => picture(c.key)) : el('span', { class: 'clue-card__unknown' }, '?')));
    })),
    el('div', { class: 'clue-verdict__text' },
      el('h4', null, 'The accusation'),
      el('p', { class: 'clue-verdict__line' }, `${accuse(accusation)}.`),
      el('p', { class: 'lair-sub' }, found.total
        ? `Based on whoever and whatever is named most often in ${plural(found.total, 'song')}. It wouldn’t stand up in court.`
        : 'Not one clue all year. The perfect crime.')));

  const exhibit = ({ song, track, artist }, i) => el('li', null,
    el('span', { class: 'clue-exhibit__no', 'aria-hidden': 'true' }, String(i + 1)),
    el('div', null,
      el('p', { class: 'clue-exhibit__song' }, el('strong', null, marked(track)), ' — ', marked(artist), ' ', spotifyLink(song.spotifyLink)),
      el('p', { class: 'clue-exhibit__meta' }, playerTag(model, song.submitter), ' · ', el('a', { href: roundHref(model, song) }, roundName(model, song)))));

  const file = (g) => {
    const items = g.exhibits.map(exhibit);
    return el('li', { class: 'clue-file' },
      el('div', { class: 'clue-file__head' },
        el('span', { class: 'clue-file__art' }, g.cards.map((c) => picture(c.key))),
        el('h4', null, g.cards.map((c) => c.name).join(' or '),
          el('span', { class: 'clue-file__count' }, plural(g.exhibits.length, 'exhibit')))),
      el('ol', { class: 'clue-exhibits' }, items.slice(0, SHOWN)),
      items.length > SHOWN ? el('details', null, el('summary', null, `Show ${items.length - SHOWN} more`), el('ol', { class: 'clue-exhibits' }, items.slice(SHOWN))) : null);
  };

  const { players, count } = found.detectives;
  return el('div', { class: 'lair-card clues' },
    el('h3', null, 'Searching For Clues'),
    el('p', { class: 'lair-sub' }, 'Every song and artist with a Cluedo room, a weapon or part of a character’s name in it.'),
    envelope,
    el('div', { class: 'clue-scene' },
      el('ul', { class: 'clue-plan', 'aria-label': 'The rooms and the victim' }, tiles('room', 'victim')),
      el('div', { class: 'clue-hands' },
        el('h4', null, 'Suspects'), el('ul', { class: 'clue-hand', 'aria-label': 'Suspects' }, tiles('suspect')),
        el('h4', null, 'Weapons'), el('ul', { class: 'clue-hand', 'aria-label': 'Weapons' }, tiles('weapon')))),
    cases.length ? el('div', { class: 'clue-cases' },
      el('h4', null, 'Year by year'),
      el('ul', null, cases.map((c) => {
        const own = findClues(c.submissions);
        return el('li', null, el('strong', null, c.season), el('span', null, `${accuse(own.accusation)}.`), el('span', { class: 'clue-cases__count' }, plural(own.total, 'song')));
      }))) : null,
    found.total ? el('ul', { class: 'clue-files', 'aria-label': 'The evidence' }, found.evidence.map(file)) : null,
    el('p', { class: 'lair-foot' },
      count > 1 ? `Chief ${players.length === 1 ? 'inspector' : 'inspectors'}: ${joinAnd(players.map((p) => model.displayName(p)))}, with ${num(count)} songs${players.length === 1 ? '' : ' each'}. ` : '',
      'Whole words only, version tags ignored. “Mrs” could be White or Peacock, and the American board’s knife and wrench count as the Dagger and the Spanner.',
      found.buried.length ? ` Not counted, but hiding inside longer words: ${joinAnd(found.buried.map((d) => `${d.clue} in “${d.word}”`))}.` : ''));
}

const marked = (parts) => parts.map((p) => (p.hit ? el('mark', null, p.text) : p.text));
