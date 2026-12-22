// Searching For Clues: a pixel Cluedo board at the bottom of the Lair.
import { el, clear } from '../util/dom.js';
import { num, plural } from '../util/format.js';
import { CARDS, findClues, accuse } from '../data/clues.js';
import { CLUE_SPRITES, OUTLINE } from '../data/clue-sprites.js';
import { pixels, playerTag, roundHref, roundName, spotifyLink } from './common.js';
import { carousel } from './carousel.js';

const SHOWN = 5; // exhibits before the rest are folded away
const joinAnd = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const picture = (key) => el('span', { class: 'clue-art', 'aria-hidden': 'true' }, pixels(key === 'black' ? OUTLINE : CLUE_SPRITES[key]));
const LABEL = { suspect: 'Suspect', room: 'Room', weapon: 'Weapon' };

/** `cases` (all-time only) is [{ season, submissions }], for one accusation a year. */
export function renderClues(model, { submissions = model.submissions, cases = [] } = {}) {
  const found = findClues(submissions);
  const { counts, accusation } = found;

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

  /** The songs behind one card. A "Mrs" song turns up under both White and Peacock. */
  const file = (c) => {
    const items = found.evidence.filter((g) => g.cards.includes(c)).flatMap((g) => g.exhibits).map(exhibit);
    return el('div', { class: 'clue-file' },
      el('div', { class: 'clue-file__head' },
        el('span', { class: 'clue-file__art' }, picture(c.key)),
        el('h4', null, c.name, el('span', { class: 'clue-file__count' }, plural(items.length, 'exhibit')))),
      el('ol', { class: 'clue-exhibits' }, items.slice(0, SHOWN)),
      items.length > SHOWN ? el('details', null, el('summary', null, `Show ${items.length - SHOWN} more`), el('ol', { class: 'clue-exhibits' }, items.slice(SHOWN))) : null);
  };

  /** One slide: a picture for every card, and the songs behind whichever is picked. */
  const scene = (label, kinds, layout, nothing) => {
    const cards = CARDS.filter((c) => kinds.includes(c.kind));
    const lit = cards.filter((c) => counts.get(c.key));
    const first = [...lit].sort((a, b) => (a.kind === 'victim') - (b.kind === 'victim') || counts.get(b.key) - counts.get(a.key))[0];
    const evidence = el('div', { 'aria-live': 'polite' }, first ? file(first) : el('p', { class: 'clue-none' }, nothing));
    const buttons = new Map();
    const pick = (c) => {
      clear(evidence).append(file(c));
      buttons.forEach((b, k) => b.setAttribute('aria-pressed', String(k === c.key)));
    };
    const tile = (c) => {
      const n = counts.get(c.key);
      const inside = [picture(c.key), el('span', { class: 'clue-tile__name' }, c.name),
        el('span', { class: 'clue-tile__count' }, n ? plural(n, 'clue') : c.kind === 'victim' ? 'The victim' : 'No clues')];
      const cls = `clue-tile clue-tile--${c.kind}${n ? ' is-found' : ''}`;
      const node = n ? el('button', { type: 'button', class: cls, 'aria-pressed': String(c === first), onclick: () => pick(c) }, inside) : el('div', { class: cls }, inside);
      if (n) buttons.set(c.key, node);
      return el('li', { class: 'clue-spot', style: layout === 'clue-plan' ? `grid-area: ${c.key}` : null }, node);
    };
    return { label, node: el('div', { class: 'clue-scene' }, el('ul', { class: layout, 'aria-label': label }, cards.map(tile)), evidence) };
  };

  const slides = [
    scene('Rooms', ['room', 'victim'], 'clue-plan', 'No room has been named yet.'),
    scene('Suspects', ['suspect'], 'clue-hand', 'Nobody has been named yet.'),
    scene('Weapons', ['weapon'], 'clue-hand', 'No weapon has turned up yet.'),
  ];
  if (cases.length) {
    slides.push({ label: 'Years', node: el('div', { class: 'clue-cases' }, el('ul', null, cases.map((c) => {
      const own = findClues(c.submissions);
      return el('li', null, el('strong', null, c.season), el('span', null, `${accuse(own.accusation)}.`), el('span', { class: 'clue-cases__count' }, plural(own.total, 'song')));
    }))) });
  }

  const { players, count } = found.detectives;
  return el('div', { class: 'lair-card clues' },
    el('h3', null, 'Searching For Clues'),
    el('p', { class: 'lair-sub' }, 'Every song and artist with a Cluedo room, a weapon or part of a character’s name in it.'),
    envelope,
    found.total ? carousel('The evidence', slides) : null,
    el('p', { class: 'lair-foot' },
      count > 1 ? `Chief ${players.length === 1 ? 'inspector' : 'inspectors'}: ${joinAnd(players.map((p) => model.displayName(p)))}, with ${num(count)} songs${players.length === 1 ? '' : ' each'}. ` : '',
      'Whole words only, version tags ignored. “Mrs” could be White or Peacock, and the American board’s knife and wrench count as the Dagger and the Spanner.',
      found.buried.length ? ` Not counted, but hiding inside longer words: ${joinAnd(found.buried.map((d) => `${d.clue} in “${d.word}”`))}.` : ''));
}

const marked = (parts) => parts.map((p) => (p.hit ? el('mark', null, p.text) : p.text));
