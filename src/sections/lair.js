// Section G: The Statistician's Lair. Relatively useless statistics.
import { el } from '../util/dom.js';
import { num, plural } from '../util/format.js';
import { titleWords, initials, zerosGiven, ALPHABET } from '../data/trivia.js';
import { colourVar } from '../theme/colours.js';
import { sectionShell, playerTag } from './common.js';

const list = (items) => items.map((d) => `${d.letter} (${num(d.count)})`).join(', ');
const joinAnd = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

export function renderLair(model) {
  const { node, body } = sectionShell({
    id: 'lair',
    kicker: 'Section G · Relatively Useless Statistics',
    title: 'The Statistician’s Lair',
    standfirst: 'In the faint words of Jessica Fletcher, data is always valuable in piecing together what happened.',
  });
  if (!model.submissions.length) {
    body.append(el('p', { class: 'muted' }, 'Nothing to count yet.'));
    return { node };
  }

  const w = titleWords(model);
  const ini = initials(model);
  const maxWord = Math.max(1, ...w.top.map((d) => d.count));

  const wordsCard = el('div', { class: 'lair-card' },
    el('h3', null, 'Top 10 words in song titles'),
    el('ol', { class: 'word-list' }, w.top.map((d, i) => el('li', null,
      el('span', { class: 'word-list__rank' }, String(i + 1)),
      el('span', { class: 'word-list__word' }, d.word),
      el('span', { class: 'word-list__bar', 'aria-hidden': 'true' }, el('span', { style: `width:${(d.count / maxWord) * 100}%` })),
      el('span', { class: 'word-list__count' }, plural(d.count, 'title'))))),
    w.alsoTied.length
      ? el('p', { class: 'lair-note' }, `Also on ${w.top[w.top.length - 1].count}: ${joinAnd(w.alsoTied.map((d) => `“${d.word}”`))}.`)
      : null,
    el('p', { class: 'lair-foot' },
      `Each word counts once per title. Version tags (“- Remastered 2011”) and “feat.” credits are ignored, as are filler words such as “the”, “I” and “you”.`,
      w.filler[0] ? ` With filler words in, “${w.filler[0].word}” wins on ${plural(w.filler[0].count, 'title')}${w.filler[1] ? `, ahead of “${w.filler[1].word}” (${w.filler[1].count})` : ''}.` : ''));

  const songsCard = letterCard({
    title: 'Song titles start with…',
    stats: ini.songs,
    unit: 'song',
    foot: `All ${num(ini.songs.counted)} submissions. Accents are ignored (À counts as A); # is a title starting with a number.`,
  });

  const a = ini.artists;
  const artistsCard = letterCard({
    title: 'Artists start with…',
    stats: a,
    unit: 'artist',
    foot: [
      `Each of the ${num(a.totalArtists)} artists counted once, with a leading “The” skipped, so The Beatles count under B.`,
      a.theCount
        ? ` Footnote for T: ${num(a.theCount)} artists start with “The”. Counting it, T would have ${num(a.tWithThe)} and ${a.tRankWithThe === 1 ? 'top the list' : `rank ${a.tRankWithThe}`}.`
        : '',
    ].join(''),
  });

  const zeros = zerosGiven(model);
  const maxZeros = Math.max(1, ...zeros.map((d) => d.zeros));
  const zerosCard = el('div', { class: 'lair-card' },
    el('h3', null, 'Most zeros handed out'),
    el('ol', { class: 'word-list word-list--players' }, zeros.map((d, i) => el('li', null,
      el('span', { class: 'word-list__rank' }, String(i + 1)),
      el('span', { class: 'word-list__word' }, playerTag(model, d.player)),
      el('span', { class: 'word-list__bar', style: `color:${colourVar(model, d.player)}`, 'aria-hidden': 'true' },
        el('span', { style: `width:${(d.zeros / maxZeros) * 100}%;background:currentColor` })),
      el('span', { class: 'word-list__count' }, `${num(d.zeros)} · ${Math.round(d.share * 100)}%`)))),
    el('p', { class: 'lair-foot' },
      'Songs a player could have given points to but gave nothing, counted only in rounds they voted in, so missed deadlines don’t count. The percentage is the share of songs they voted on that got nothing.'));

  body.append(el('div', { class: 'lair' }, wordsCard, zerosCard, songsCard, artistsCard));
  return { node };
}

function letterCard({ title, stats, unit, foot }) {
  const max = Math.max(1, ...ALPHABET.map((l) => stats.counts.get(l)));
  const most = new Set(stats.most.map((d) => d.letter));
  const least = new Set(stats.least.map((d) => d.letter));
  const facts = el('dl', { class: 'lair-facts' },
    el('div', null, el('dt', null, 'Most common'), el('dd', null, list(stats.most))),
    el('div', null, el('dt', null, 'Least common'), el('dd', null, list(stats.least))),
    stats.never.length ? el('div', null, el('dt', null, 'Never'), el('dd', null, stats.never.join(', '))) : null);
  const strip = el('ul', { class: 'letter-strip', 'aria-label': `${title} Count for each letter` },
    ALPHABET.map((l) => {
      const c = stats.counts.get(l);
      const cls = ['letter-strip__item', most.has(l) ? 'is-most' : '', least.has(l) ? 'is-least' : '', c === 0 ? 'is-none' : ''].join(' ').trim();
      return el('li', { class: cls, title: `${l === '#' ? 'Numbers' : l}: ${plural(c, unit)}` },
        el('span', { class: 'letter-strip__bar', 'aria-hidden': 'true' }, el('span', { style: `height:${(c / max) * 100}%` })),
        el('span', { class: 'letter-strip__label', 'aria-hidden': 'true' }, l),
        el('span', { class: 'visually-hidden' }, `${l === '#' ? 'Numbers' : l}: ${c}`));
    }));
  return el('div', { class: 'lair-card' }, el('h3', null, title), facts, strip, el('p', { class: 'lair-foot' }, foot));
}
