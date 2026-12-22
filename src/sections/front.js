// Front page: headline and season summary tiles.
import { el, svg } from '../util/dom.js';
import { num, plural } from '../util/format.js';

/** A magazine-cover starburst: `n` points around a circle, as an SVG point list. */
const burst = (n, outer, inner) => Array.from({ length: n * 2 }, (_, i) => {
  const r = i % 2 ? inner : outer;
  const a = (i * Math.PI) / n;
  return `${(50 + r * Math.sin(a)).toFixed(2)},${(50 - r * Math.cos(a)).toFixed(2)}`;
}).join(' ');

/** Keep short hyphenated words like “ding-dong” on one line. */
const unbroken = (text) => text.replace(/\S+-\S+/g, (w) => (w.length <= 12 ? w.replace(/-/g, '-\u2060') : w)); // word joiner: no break after the hyphen

const quizSticker = () => el('a', { class: 'burst', href: '?season=quiz' },
  svg('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true', focusable: 'false' },
    svg('polygon', { class: 'burst__star', points: burst(20, 50, 43) }),
    svg('circle', { class: 'burst__ring', cx: 50, cy: 50, r: 39 })),
  el('span', { class: 'burst__words' },
    el('span', null, 'Play the'), ' ', el('strong', null, 'Quiz'), ' ', el('span', null, 'now!')));

/** `quiz` adds the sticker that links to it. */
export function renderFront(model, s, { quiz = false } = {}) {
  const name = (p) => model.displayName(p);
  const leaders = s.leaders.map((r) => name(r.player));
  const remaining = s.remainingRounds;

  let headline;
  let standfirst;
  if (!s.lastScoredRound) {
    headline = 'The season is about to begin';
    standfirst = 'No results yet. Check back after the first round.';
  } else if (remaining === 0) {
    headline = leaders.length > 1 ? `${leaders.join(' and ')} share the title` : `${leaders[0]} wins the Lansbury League`;
    standfirst = s.second ? `${num(s.leaders[0].total)} points, ${plural(s.gap, 'point')} clear of ${name(s.second.player)} after ${s.totalRounds} rounds.` : '';
  } else {
    headline = leaders.length > 1
      ? `${leaders.join(' and ')} level at the top with ${plural(remaining, 'round')} to go`
      : `${leaders[0]} leads by ${plural(s.gap, 'point')} with ${plural(remaining, 'round')} to go`;
    const live = s.inProgress[0];
    standfirst = [
      s.second ? `${name(s.second.player)} is the closest challenger.` : '',
      live ? `Round ${live.round}, “${live.theme}”, is being voted on now.` : '',
    ].filter(Boolean).join(' ');
  }

  // A headline written for this season replaces the worked-out one; a round being voted on still gets a mention.
  if (model.frontPage) {
    const live = s.inProgress[0];
    headline = model.frontPage.headline;
    standfirst = [model.frontPage.standfirst, live ? `Round ${live.round}, “${live.theme}”, is being voted on now.` : ''].filter(Boolean).join(' ');
  }

  const tile = (label, value, note, isName = false) => el('div', { class: 'tile' },
    el('p', { class: 'tile__label' }, label),
    el('p', { class: `tile__value${isName ? ' tile__value--name' : ''}` }, value),
    note ? el('p', { class: 'tile__note' }, note) : null);

  const tiles = el('div', { class: 'tiles', role: 'list' },
    tile(remaining ? 'Leader' : leaders.length > 1 ? 'Champions' : 'Champion', leaders.join(' & ') || '–', s.leaders[0] ? `${num(s.leaders[0].total)} points` : '', leaders.join(' & ').length > 9),
    tile('Margin', s.second ? `${num(s.gap)} pts` : '–', s.second ? `over ${name(s.second.player)}` : ''),
    tile('Rounds', `${s.lastScoredRound} of ${s.totalRounds}`, remaining ? `${plural(remaining, 'round')} left` : 'season complete'),
    tile('Songs', num(s.songs), `by ${plural(s.players, 'player')}, ${num(s.artists)} artists`),
    tile('Points handed out', num(s.pointsAwarded), `across ${num(s.votes)} votes`),
    tile('Comments', num(s.comments), `plus ${num(s.ownComments)} notes on own songs`));
  for (const t of tiles.children) t.setAttribute('role', 'listitem');

  return el('section', { class: 'front', 'aria-labelledby': 'front-title' },
    el('div', { class: `front__top${quiz ? ' front__top--burst' : ''}` },
      el('h2', { class: 'front__headline', id: 'front-title' }, unbroken(headline)),
      quiz ? quizSticker() : null,
      standfirst ? el('p', { class: 'front__standfirst' }, standfirst) : null),
    tiles);
}
