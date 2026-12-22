// The all-time page (?season=all): every season added together. Reached from the seasons bar only.
import { el, clear } from '../util/dom.js';
import { num, plural, ordinal, pct } from '../util/format.js';
import {
  buildAllTime, allTimeTable, headToHead, bestSongs, bestOfEachSeason, repeatSongs, topArtists, records,
} from '../data/alltime.js';
import { seasonHref } from '../data/seasons.js';
import { applyPlayerColours, colourVar } from '../theme/colours.js';
import { sectionShell, playerTag, spotifyLink } from './common.js';

const joinAnd = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const share = (x) => `${(x * 100).toFixed(1)}%`;
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
/** "four titles": small numbers in words, for headlines. */
const inWords = (n, word) => `${WORDS[n] || num(n)} ${n === 1 ? word : `${word}s`}`;
const capital = (s) => s[0].toUpperCase() + s.slice(1);
const times = (x) => `${x.toFixed(2)}×`;

export function renderAllTime({ seasons, editions, currentPlayers }) {
  const at = buildAllTime(editions);
  applyPlayerColours(at, currentPlayers);
  const ctx = {
    at,
    table: allTimeTable(at),
    /** Link to a round in its own season. */
    roundLink: (e, text = `${e.season} round ${e.round}`) => el('a', { href: seasonHref(seasons, e.season, `rounds/${e.round}`) }, text),
    seasonLink: (season, text = season) => el('a', { href: seasonHref(seasons, season) }, text),
  };

  const span = `${at.seasons[0]} to ${at.seasons[at.seasons.length - 1]}`;
  document.title = 'The Lansbury Gazette · All time';
  document.getElementById('est').textContent = `From the archives: ${span}`;
  document.getElementById('dateline').textContent = `Lansbury League · All time · ${plural(at.rounds.length, 'round')}, ${span}`;
  document.querySelector('.colophon p').textContent = `Printed from the Music League results of ${plural(at.seasons.length, 'season')}. No Spotify API was harmed.`;

  const build = [
    ['honours', 'Honours', renderHonours], ['table', 'The Table', renderTable], ['duels', 'Head to Head', renderDuels],
    ['best', 'Best Songs', renderBest], ['repeats', 'Old Favourites', renderRepeats], ['records', 'Records', renderRecords],
  ];
  clear(document.querySelector('.sitenav__list')).append(...build.map(([id, label]) => el('li', null, el('a', { href: `#${id}` }, label))));

  const sections = Object.fromEntries(build.map(([id, , fn]) => [id, fn(ctx)]));
  return { nodes: [renderFront(ctx), ...build.map(([id]) => sections[id].node)], sections };
}

function renderFront({ at, table }) {
  const finished = at.honours.filter((h) => h.complete);
  const live = at.honours.filter((h) => !h.complete);
  const most = Math.max(0, ...table.map((r) => r.titles));
  const holders = table.filter((r) => most && r.titles === most).map((r) => at.displayName(r.player));
  const wins = [...table].sort((a, b) => b.wins - a.wins)[0];

  let headline = 'Every season, added together';
  if (holders.length === 1 && most > 1 && most === finished.length) headline = `${capital(inWords(finished.length, 'finished season'))}, ${inWords(most, 'title')} for ${holders[0]}`;
  else if (holders.length) headline = `${joinAnd(holders)} ${holders.length > 1 ? 'lead' : 'leads'} the way on ${inWords(most, 'title')}`;

  const tile = (label, value, note, isName) => el('div', { class: 'tile', role: 'listitem' },
    el('p', { class: 'tile__label' }, label),
    el('p', { class: `tile__value${isName ? ' tile__value--name' : ''}` }, value),
    el('p', { class: 'tile__note' }, note));
  const artists = topArtists(at);
  return el('section', { class: 'front', 'aria-labelledby': 'front-title' },
    el('h2', { class: 'front__headline', id: 'front-title' }, headline),
    el('p', { class: 'front__standfirst' },
      live.length
        ? `${live.map((h) => `${h.season} counts up to round ${h.played} of ${h.totalRounds}`).join('; ')}, and its title is still to be won.`
        : 'The whole archive, in one place.'),
    el('div', { class: 'tiles', role: 'list' },
      tile('Seasons', num(at.seasons.length), `${num(finished.length)} finished`),
      tile('Rounds', num(at.rounds.length), 'with results in'),
      tile('Songs', num(at.entries.length), `by ${plural(at.players.length, 'player')}`),
      tile('Artists', num(artists.total), artists.top[0] ? `${artists.top[0].artist} most often, ${artists.top[0].count} times` : ''),
      tile('Most titles', holders.join(' & ') || '–', plural(most, 'title'), holders.join(' & ').length > 9),
      tile('Most round wins', wins ? at.displayName(wins.player) : '–', wins ? `${num(wins.wins)} from ${plural(wins.rounds, 'round')}` : '', wins && at.displayName(wins.player).length > 9)));
}

/* ----------------------------------------------------------------- honours */

function renderHonours({ at, table, seasonLink }) {
  const { node, body } = sectionShell({
    id: 'honours',
    kicker: 'All time · Roll of Honour',
    title: 'Where everyone finished',
    standfirst: 'Every final table side by side. Pick a year to read that season in full.',
  });
  const placeOf = (h, p) => h.table.find((r) => r.player === p);
  const order = table.map((r) => r.player).sort((a, b) => {
    const key = (p) => at.honours.map((h) => placeOf(h, p)?.place).filter(Boolean);
    const [x, y] = [key(a), key(b)];
    return y.length - x.length || x.reduce((t, d) => t + d, 0) / x.length - y.reduce((t, d) => t + d, 0) / y.length;
  });
  body.append(el('div', { class: 'table-scroll' }, el('table', { class: 'places' },
    el('caption', { class: 'visually-hidden' }, 'Finishing position of each player in each season'),
    el('thead', null, el('tr', null, el('th', { scope: 'col' }, 'Player'),
      at.honours.map((h) => el('th', { scope: 'col' }, seasonLink(h.season), el('small', null, h.complete ? `of ${h.table.length}` : 'so far'))))),
    el('tbody', null, order.map((p) => el('tr', null, el('th', { scope: 'row' }, playerTag(at, p)),
      at.honours.map((h) => {
        const r = placeOf(h, p);
        return r
          ? el('td', { class: `place--${r.place}${h.complete ? '' : ' place--live'}`, title: `${plural(r.total, 'point')}` }, ordinal(r.place))
          : el('td', { class: 'place--none' }, el('span', { 'aria-hidden': 'true' }, '–'), el('span', { class: 'visually-hidden' }, 'Didn’t play'));
      })))))));
  const line = (h) => (h.complete
    ? `${h.season}: ${joinAnd(h.champions.map(at.displayName))} by ${plural(h.gap, 'point')}`
    : `${h.season}: ${joinAnd(h.leaders.map(at.displayName))} ${h.leaders.length > 1 ? 'level at the top' : `${h.gap} ahead`} with ${plural(h.totalRounds - h.played, 'round')} to go`);
  body.append(el('p', { class: 'lair-note' }, `${at.honours.map(line).join('. ')}.`));
  return { node };
}

/* ------------------------------------------------------------------- table */

function renderTable({ at, table }) {
  const { node, body } = sectionShell({
    id: 'table',
    kicker: 'All time · The Table',
    title: 'The all-time table',
    standfirst: 'Voters have had 10, 15 or 20 points to hand out depending on the year, so points can’t simply be added up. This uses each song’s share of the points given out in its round.',
  });
  const head = (text, cls = 'num', title) => el('th', { scope: 'col', class: cls, title }, text);
  body.append(el('div', { class: 'table-scroll' }, el('table', { class: 'whatif alltime-table' },
    el('caption', { class: 'visually-hidden' }, 'All-time figures for every player, best first'),
    el('thead', null, el('tr', null, head('Pos'), head('Player', null), head('v even split', 'num', 'Average share of a round’s points, against an even split between the songs in it'),
      head('Avg share'), head('Titles'), head('Wins'), head('Win rate'), head('Top 3'), head('Rounds'), head('Seasons'))),
    el('tbody', null, table.map((r, i) => el('tr', null,
      el('td', { class: 'num whatif__pos' }, String(i + 1)),
      el('th', { scope: 'row' }, playerTag(at, r.player)),
      el('td', { class: 'num whatif__total' }, times(r.par)),
      el('td', { class: 'num' }, share(r.share)),
      el('td', { class: 'num' }, r.titles ? num(r.titles) : '–'),
      el('td', { class: 'num' }, num(r.wins)),
      el('td', { class: 'num' }, pct(r.wins / r.rounds)),
      el('td', { class: 'num' }, num(r.podiums)),
      el('td', { class: 'num' }, num(r.rounds)),
      el('td', { class: 'num' }, num(r.seasons))))))),
  el('p', { class: 'lair-foot' },
    'In a ten-song round an even split is 10% each, so a song on 15% scores 1.50×. The table is in that order because average share flatters anyone who played in the early seasons, when there were fewer songs to share the points. Songs that lost their points to a missed vote count as zero.'));
  return { node };
}

/* ------------------------------------------------------------ head to head */

function renderDuels({ at, seasonLink }) {
  const { node, body } = sectionShell({
    id: 'duels',
    kicker: 'All time · Head to Head',
    title: 'Who finishes above whom',
    standfirst: 'Read along a row: how often that player’s song finished above each rival’s, out of the rounds where both had one in. Tap a square for the record by season.',
  });
  const h = headToHead(at);
  const rates = h.cells.map((c) => c.rate);
  const [lo, hi] = [Math.min(...rates), Math.max(...rates)];
  const wrap = el('div', { class: 'heatmap-wrap' });
  const detail = el('div', { class: 'pair-detail', 'aria-live': 'polite' }, el('p', { class: 'muted' }, 'Tap any square to see the record behind it.'));
  const name = at.displayName;
  const buttons = [];

  const show = (c, btn) => {
    for (const b of buttons) b.setAttribute('aria-pressed', String(b === btn));
    clear(detail).append(
      el('h3', null, `${name(c.player)} v ${name(c.rival)}`),
      el('div', { class: 'pair-detail__figures' },
        el('span', null, el('strong', null, num(c.above)), ` to ${name(c.player)}`),
        el('span', null, el('strong', null, num(c.below)), ` to ${name(c.rival)}`),
        c.level ? el('span', null, el('strong', null, num(c.level)), ' level') : null,
        el('span', { class: 'muted' }, `${plural(c.met, 'round')} together`)),
      el('div', { class: 'table-scroll' }, el('table', { class: 'whatif', style: 'max-width:34rem' },
        el('thead', null, el('tr', null, el('th', { scope: 'col' }, 'Season'),
          [name(c.player), name(c.rival), 'Level'].map((t) => el('th', { scope: 'col', class: 'num' }, t)))),
        el('tbody', null, [...c.seasons].reverse().map((s) => el('tr', null,
          el('th', { scope: 'row' }, seasonLink(s.season)),
          el('td', { class: `num${s.above > s.below ? ' whatif__total' : ''}` }, num(s.above)),
          el('td', { class: `num${s.below > s.above ? ' whatif__total' : ''}` }, num(s.below)),
          el('td', { class: 'num whatif__muted' }, s.level ? num(s.level) : '–')))))));
  };

  const short = (p) => (name(p).length > 11 ? `${name(p).slice(0, 10)}…` : name(p));
  const order = [...at.players].sort((a, b) => name(a).localeCompare(name(b), 'en', { sensitivity: 'base' }));
  wrap.append(el('table', { class: 'heatmap' },
    el('caption', { class: 'visually-hidden' }, 'Percentage of shared rounds in which the row player finished above the column player'),
    el('thead', null, el('tr', null, el('th', { class: 'corner', scope: 'col' }, 'above →'),
      order.map((p) => el('th', { scope: 'col', title: name(p) }, el('span', { style: `border-bottom:3px solid ${colourVar(at, p)}` }, short(p)))))),
    el('tbody', null, order.map((a) => el('tr', null, el('th', { scope: 'row', title: name(a) }, playerTag(at, a)),
      order.map((b) => {
        const c = h.get(a, b);
        if (!c) {
          return el('td', null, el('span', { class: 'cell cell--self', style: 'display:block' },
            el('span', { class: 'visually-hidden' }, a === b ? 'Same player' : 'Never met')));
        }
        const t = hi > lo ? (c.rate - lo) / (hi - lo) : 0.5;
        const btn = el('button', {
          type: 'button', class: `cell${t > 0.55 ? ' is-strong' : ''}`, style: `--t:${t.toFixed(3)}`, 'aria-pressed': 'false',
          'aria-label': `${name(a)} finished above ${name(b)} in ${c.above} of ${plural(c.met, 'round')}, ${pct(c.rate)}`,
          onclick: () => show(c, btn),
        }, String(Math.round(c.rate * 100)));
        buttons.push(btn);
        return el('td', null, btn);
      }))))));
  body.append(wrap,
    el('div', { class: 'legend-ramp', 'aria-hidden': 'true' }, el('span', null, pct(lo)), el('span', { class: 'ramp' }), el('span', null, `${pct(hi)} of rounds`)),
    detail);
  return { node };
}

/* -------------------------------------------------------------- best songs */

function renderBest({ at, roundLink }) {
  const { node, body } = sectionShell({
    id: 'best',
    kicker: 'All time · Best Songs',
    title: 'The greatest songs ever entered',
    standfirst: 'Ranked by share of the points given out in their round.',
  });
  const views = [
    ['share', 'Share of points', () => bestSongs(at), 'The simplest measure, but it favours the early seasons, when a round sometimes had only three or four songs to share the points.'],
    ['par', 'Against an even split', () => bestSongs(at, 'par'), 'How many times bigger than an even split the share was, so small and large rounds compete on level terms.'],
    ['season', 'Best of each season', () => bestOfEachSeason(at), 'The biggest share of a round’s points in each season.'],
  ];
  const list = el('ol', { class: 'tally tally--songs' });
  const note = el('p', { class: 'lair-foot' });
  const btns = views.map((v) => el('button', { type: 'button', 'aria-pressed': 'false', onclick: () => draw(v) }, v[1]));
  function draw(view) {
    const [key, , songs, text] = view;
    btns.forEach((b, i) => b.setAttribute('aria-pressed', String(views[i] === view)));
    note.textContent = text;
    clear(list).append(...songs().map((e, i) => el('li', null,
      el('span', { class: 'word-list__rank' }, String(i + 1)),
      el('div', { class: 'tally__main' },
        el('span', { class: 'song-ref' }, el('span', { class: 't' }, e.track), ' — ', e.artist, ' ', spotifyLink(e.spotifyLink)),
        el('div', null, playerTag(at, e.submitter)),
        el('div', { class: 'tally__detail' }, roundLink(e), ` · ${e.theme} · ${plural(e.points, 'point')}, ${plural(e.songs, 'song')} in, ${key === 'par' ? `${share(e.share)} of the points` : `${times(e.par)} an even split`}`)),
      el('span', { class: 'tally__figure' }, key === 'par' ? times(e.par) : share(e.share)))));
  }
  body.append(el('div', { class: 'controls' }, el('div', { class: 'segmented', role: 'group', 'aria-label': 'Rank by' }, btns)), list, note);
  draw(views[0]);
  return { node };
}

/* ---------------------------------------------------------- old favourites */

function renderRepeats({ at, roundLink }) {
  const { node, body } = sectionShell({
    id: 'repeats',
    kicker: 'All time · Old Favourites',
    title: 'Haven’t we heard this one before?',
    standfirst: 'Songs that have come back for another go, and the artists the league can’t leave alone.',
  });
  const groups = repeatSongs(at);
  const item = (g) => el('li', null,
    el('p', null, el('strong', null, g.track), ' — ', g.artist, ' ', spotifyLink(g.spotifyLink)),
    el('p', { class: 'meta' }, g.entries.map((e, i) => [i ? ' · ' : '', roundLink(e, `${e.season} R${e.round}`), ` ${at.displayName(e.submitter)}, ${ordinal(e.rank)}`]),
      g.loyal ? el('em', null, ` · All ${at.displayName(g.loyal)}.`) : null));
  const often = groups.filter((g) => g.entries.length > 2);
  const twice = groups.filter((g) => g.entries.length === 2);

  const songsCard = el('div', { class: 'lair-card' },
    el('h3', null, 'Three times or more'),
    often.length ? el('ul', { class: 'repeats' }, often.map(item)) : el('p', { class: 'muted' }, 'No song has been in three times yet.'),
    twice.length
      ? el('details', { class: 'award__extra' }, el('summary', null, `Show the ${plural(twice.length, 'song')} entered twice`), el('ul', { class: 'repeats' }, twice.map(item)))
      : null,
    el('p', { class: 'lair-foot' }, 'Different versions of a song by the same artist count together.'));

  const artists = topArtists(at);
  const winless = artists.top.filter((a) => !a.wins);
  const artistsCard = el('div', { class: 'lair-card' },
    el('h3', null, 'Most-entered artists'),
    el('ol', { class: 'tally' }, artists.top.map((a, i) => el('li', null,
      el('span', { class: 'word-list__rank' }, String(i + 1)),
      el('div', { class: 'tally__main' }, el('strong', null, a.artist),
        el('div', { class: 'tally__detail' }, `${a.wins ? plural(a.wins, 'win') : 'no wins'} · ${a.fans[0][1] > 1
          ? `most often from ${joinAnd(a.fans.filter((f) => f[1] === a.fans[0][1]).map((f) => at.displayName(f[0])))} (${a.fans[0][1]})`
          : `from ${plural(a.fans.length, 'different player')}`}`)),
      el('span', { class: 'tally__figure' }, num(a.count))))),
    winless.length ? el('p', { class: 'lair-note' }, `Still without a round win: ${joinAnd(winless.map((a) => `${a.artist} (${plural(a.count, 'try', 'tries')})`))}.`) : null,
    artists.alsoTied ? el('p', { class: 'lair-foot' }, `${plural(artists.alsoTied, 'more artist')} ${artists.alsoTied === 1 ? 'is' : 'are'} level with the last on the list.`) : null);

  body.append(el('div', { class: 'lair' }, songsCard, artistsCard));
  return { node };
}

/* ----------------------------------------------------------------- records */

function renderRecords({ at, roundLink, seasonLink }) {
  const { node, body } = sectionShell({
    id: 'records',
    kicker: 'All time · The Record Book',
    title: 'Records',
    standfirst: 'Runs and waits carry straight on from one season to the next.',
  });
  const r = records(at);
  const who = (p) => el('div', null, playerTag(at, p));
  const card = (title, sub, rows) => el('div', { class: 'lair-card' },
    el('h3', null, title), el('p', { class: 'lair-sub' }, sub),
    rows.length
      ? el('ol', { class: 'tally' }, rows.map(({ rank, main, detail, figure }) => el('li', null,
        el('span', { class: 'word-list__rank' }, String(rank)),
        el('div', { class: 'tally__main' }, main, detail ? el('div', { class: 'tally__detail' }, detail) : null),
        el('span', { class: 'tally__figure' }, figure))))
      : el('p', { class: 'muted' }, 'Nothing to report yet.'));
  /** Everyone in the top `n` places, ties included, with shared places numbered the same. */
  const top = (list, value, row, n = 3) => list
    .map((d) => ({ d, rank: 1 + list.filter((o) => value(o) > value(d)).length }))
    .filter((x) => x.rank <= n).map(({ d, rank }) => ({ rank, ...row(d) }));
  const span = (d) => [roundLink(d.from), ' to ', roundLink(d.to)];

  body.append(el('div', { class: 'lair' },
    card('Longest Winning Run', 'Round wins in a row.',
      top(r.winning, (d) => d.length, (d) => ({ main: who(d.player), detail: span(d), figure: num(d.length) }), 1)),
    card('Longest Run in the Top Three', 'Rounds in a row finishing third or better.',
      top(r.podium, (d) => d.length, (d) => ({ main: who(d.player), detail: span(d), figure: num(d.length) }))),
    card('Biggest Wins', 'Gap between first and second, in share of the round’s points.',
      top(r.margins, (d) => d.margin, (d) => ({
        main: [el('strong', null, d.first.track), who(d.first.submitter)],
        detail: [roundLink(d), ` · ${share(d.first.share)} to ${share(d.second.share)}`], figure: share(d.margin),
      }))),
    card('Longest Wait Between Wins', 'Rounds from one win to the next.',
      top(r.waits, (d) => d.gap, (d) => ({ main: who(d.player), detail: span(d), figure: num(d.gap) }))),
    card('Closest Title Races', 'Final gap as a share of all the points given out that season.',
      r.titleRaces.slice(0, 3).map((h, i) => ({
        rank: i + 1, main: [seasonLink(h.season), who(h.champions[0])],
        detail: `${plural(h.gap, 'point')} ahead of ${at.displayName(h.table.find((t) => t.place === 2)?.player)}`, figure: `${(h.gapShare * 100).toFixed(1)}%`,
      }))),
    card('Best Season for Wins', 'Share of a season’s rounds won.',
      top(r.seasonWins, (d) => d.rate, (d) => ({ main: who(d.player), detail: [seasonLink(d.season), ` · ${num(d.wins)} of ${plural(d.rounds, 'round')}`], figure: pct(d.rate) }))),
    card('Never Off Duty', `Rounds entered and voted in, out of ${num(at.rounds.length)}.`,
      top(r.everPresent, (d) => d.rounds, (d) => ({
        main: who(d.player), figure: num(d.rounds),
        detail: d.joinedAfter
          ? [d.rounds + d.before === at.rounds.length ? 'every one since joining after ' : 'joined after ', roundLink(d.joinedAfter)]
          : null,
      }))),
    card('The Dog’s Best Friend', 'Most rounds where a missed vote wiped out the points.',
      top(r.missed, (d) => d.missedVotes, (d) => ({ main: who(d.player), detail: `in ${plural(d.rounds, 'round')}`, figure: num(d.missedVotes) })))));
  return { node };
}
