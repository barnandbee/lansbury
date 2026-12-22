// Section G: The Statistician's Lair. Relatively useless statistics.
import { el } from '../util/dom.js';
import { num, plural } from '../util/format.js';
import { titleWords, initials, zerosGiven, winGaps, withoutPenalties, pointsPerVote, titleLanguages, ALPHABET } from '../data/trivia.js';
import { colourVar } from '../theme/colours.js';
import { sectionShell, playerTag, songRef } from './common.js';
import { renderScrabble } from './scrabble.js';
import { renderClues } from './clues.js';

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

  const ini = initials(model);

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

  const g = winGaps(model);
  const maxGap = Math.max(1, ...g.gaps.map((d) => d.gap));
  const gapsCard = el('div', { class: 'lair-card' },
    el('h3', null, 'Waiting for a Number Two'),
    el('p', { class: 'lair-sub' }, 'The longest wait between one round win and the next.'),
    el('ol', { class: 'word-list word-list--players' }, g.gaps.map((d, i) => el('li', null,
      el('span', { class: 'word-list__rank' }, String(i + 1)),
      el('span', { class: 'word-list__word' }, playerTag(model, d.player)),
      el('span', { class: 'word-list__bar', style: `color:${colourVar(model, d.player)}`, 'aria-hidden': 'true' },
        el('span', { style: `width:${(d.gap / maxGap) * 100}%;background:currentColor` })),
      el('span', { class: 'word-list__count' }, `${plural(d.gap, 'round')} · R${d.from}→${d.to}`)))),
    g.waiting.length
      ? el('p', { class: 'lair-note' }, 'Still waiting for a number two: ',
        g.waiting.map((d, i) => [i ? '; ' : '', el('strong', null, model.displayName(d.player)),
          `, one win (round ${d.since}), ${plural(d.rounds, 'round')} ago`]), '.')
      : null,
    el('p', { class: 'lair-foot' }, 'Counted in rounds: a win in round 9 and the next in round 44 is a 35-round wait.'));

  const wp = withoutPenalties(model);
  const moved = (d) => d.actualPlace - d.place;
  const whatIfCard = el('div', { class: 'lair-card' },
    el('h3', null, 'If Nobody Had Missed a Vote'),
    el('p', { class: 'lair-sub' }, 'Final totals with every no-vote penalty handed back, then an estimate for a season where everyone entered and voted every round.'),
    el('div', { class: 'table-scroll' }, el('table', { class: 'whatif' },
      el('caption', { class: 'visually-hidden' }, `Totals after round ${model.lastScoredRound} without no-vote penalties`),
      el('thead', null,
        el('tr', { class: 'whatif__groups' },
          el('td', { colspan: 2 }),
          el('th', { scope: 'colgroup', colspan: 4 }, 'Penalties handed back'),
          el('th', { scope: 'colgroup', colspan: 2, class: 'whatif__full' }, 'Full season (est.)')),
        el('tr', null,
        el('th', { scope: 'col', class: 'num' }, 'Pos'),
        el('th', { scope: 'col' }, 'Player'),
        el('th', { scope: 'col', class: 'num' }, 'Real'),
        el('th', { scope: 'col', class: 'num whatif__lost' }, 'Lost'),
        el('th', { scope: 'col', class: 'num' }, 'Total'),
        el('th', { scope: 'col', class: 'num' }, 'Move'),
        el('th', { scope: 'col', class: 'num whatif__full', title: 'Estimated total if everyone had played and voted every round' }, 'Full'),
        el('th', { scope: 'col', class: 'num', title: 'Estimated position if everyone had played and voted every round' }, 'Pos'))),
      el('tbody', null, wp.map((d) => el('tr', null,
        el('td', { class: 'num whatif__pos' }, String(d.place)),
        el('th', { scope: 'row' }, playerTag(model, d.player)),
        el('td', { class: 'num whatif__muted' }, num(d.actual), el('span', { class: 'whatif__realpos' }, ` (${d.actualPlace})`)),
        el('td', { class: 'num whatif__muted whatif__lost' }, d.lost ? `+${num(d.lost)}` : '–'),
        el('td', { class: 'num whatif__total' }, num(d.total)),
        el('td', { class: 'num' }, moved(d) > 0
          ? el('span', { class: 'whatif__up', 'aria-label': `up ${moved(d)}` }, `▲${moved(d)}`)
          : moved(d) < 0
            ? el('span', { class: 'whatif__down', 'aria-label': `down ${-moved(d)}` }, `▼${-moved(d)}`)
            : el('span', { class: 'whatif__muted', 'aria-label': 'no change' }, '–')),
        el('td', { class: 'num whatif__total whatif__full' }, num(Math.round(d.full))),
        el('td', { class: 'num whatif__pos' }, String(d.fullPlace))))))),
    el('p', { class: 'lair-foot' },
      'Real is the actual total. On wider screens it shows the real league position in brackets, and Lost shows the no-vote penalties. Total hands those penalties back and changes nothing else.'),
    el('p', { class: 'lair-foot' },
      `Full and its Pos are an estimate. Every missed round is filled in: the absent player’s song gets points from each voter at that voter’s usual rate for them (Section C, per shared round), and the rest of each ballot shrinks to make room. Every missed vote is cast too, sharing ${model.ballotPoints} points in line with that player’s usual taste. Every ballot still adds up to ${model.ballotPoints}, so the extra points for one player come partly out of everyone else’s. It’s a guess at what might have been, not a recount.`));

  const divided = pointsPerVote(model);
  const dividedCard = el('div', { class: 'lair-card' },
    el('h3', null, 'A Divided Populus'),
    el('p', { class: 'lair-sub' }, 'The songs with the most points per vote. Fewer takers, but keener ones.'),
    el('ol', { class: 'tally' }, divided.map((d) => el('li', null,
      el('span', { class: 'word-list__rank' }, `${d.place}${d.tied ? '=' : ''}`),
      el('div', { class: 'tally__main' },
        songRef(model, d.song, { showSubmitter: true }),
        el('div', { class: 'tally__detail' }, `${plural(d.points, 'point')} from ${plural(d.votes, 'vote')}: ${d.ballots.join(', ')}`)),
      el('span', { class: 'tally__figure' }, d.average.toFixed(1), el('span', { class: 'visually-hidden' }, ' points per vote'))))),
    el('p', { class: 'lair-foot' }, `A vote is anyone who gave the song at least a point. Everyone has ${model.ballotPoints} to hand out each round.`));

  body.append(el('div', { class: 'lair' }, wordsCard(model), zerosCard, songsCard, artistsCard, gapsCard, whatIfCard, dividedCard,
    model.languages.length ? languagesCard(model) : null, renderScrabble(model), renderClues(model)));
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

export function wordsCard(model) {
  const w = titleWords(model);
  const maxWord = Math.max(1, ...w.top.map((d) => d.count));
  return el('div', { class: 'lair-card' },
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
}

export function languagesCard(model) {
  const lang = titleLanguages(model);
  return el('div', { class: 'lair-card' },
    el('h3', null, 'Languages Covered'),
    el('p', { class: 'lair-sub' }, `${num(lang.languages)} languages, going by what’s sung. English has ${plural(lang.english, 'song')}. The rest:`),
    el('ul', { class: 'tally tally--languages' }, lang.others.map((d) => el('li', null,
      el('span', { class: 'word-list__word' }, d.language),
      languageTitles([...new Set(d.titles)]),
      el('span', { class: 'tally__figure' }, num(d.count), el('span', { class: 'visually-hidden' }, d.count === 1 ? ' song' : ' songs'))))),
    el('p', { class: 'lair-foot' },
      'Judged on the lyrics, whatever the title says. A stray foreign phrase doesn’t count.',
      lang.doubles.length ? ` ${joinAnd([...new Set(lang.doubles)])} ${new Set(lang.doubles).size === 1 ? 'mixes' : 'mix'} languages, so ${new Set(lang.doubles).size === 1 ? 'it counts' : 'they count'} under each.` : ''));
}

/** Song titles in one language, folded away when there are a lot of them. */
function languageTitles(titles) {
  const list = titles.join(' · ');
  return titles.length <= 12 ? el('span', { class: 'tally__detail' }, list)
    : el('details', { class: 'tally__detail' }, el('summary', null, `Show all ${titles.length}`), list);
}
