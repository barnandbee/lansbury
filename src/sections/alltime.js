// The all-time page (?season=all): every season added together. Reached from the seasons bar only.
import { el, svg, clear, onResize } from '../util/dom.js';
import { num, one, plural, ordinal, pct } from '../util/format.js';
import {
  buildAllTime, playerNumbers, headToHead, bestSongs, bestOfEachPlayer, bestOfEachSeason, repeatSongs, topArtists, records,
  lifetimeAwards, lineUps, mergedTitles, MIN_SONGS, RIVAL_ROUNDS, closestRivalries, wipeouts, turnarounds,
} from '../data/alltime.js';
import { seasonHref } from '../data/seasons.js';
import { applyPlayerColours, colourVar } from '../theme/colours.js';
import { sectionShell, playerTag, spotifyLink, sprite, badge, mastheadBlock } from './common.js';
import { awardGrid } from './awards.js';
import { wordsCard, languagesCard } from './lair.js';
import { renderScrabble } from './scrabble.js';
import { renderClues } from './clues.js';

const joinAnd = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const share = (x) => `${(x * 100).toFixed(1)}%`;

export function renderAllTime({ seasons, editions, settings = {}, currentPlayers }) {
  const at = buildAllTime(editions);
  applyPlayerColours(at, currentPlayers);
  at.roundHref = (e) => seasonHref(seasons, e.season, `rounds/${e.round}`);
  const ctx = {
    at, settings,
    /** Link to a round in its own season. */
    roundLink: (e, text = `${e.season} round ${e.round}`) => el('a', { href: at.roundHref(e) }, text),
    seasonLink: (season, text = season, hash = '') => el('a', { href: seasonHref(seasons, season, hash) }, text),
  };

  const span = `${at.seasons[0]} to ${at.seasons[at.seasons.length - 1]}`;
  document.title = 'The Lansbury Gazette · All time';
  document.getElementById('est').textContent = `${plural(at.seasons.length, 'season')} in one volume`;
  mastheadBlock('compendium', 'Special compendium issue', `${at.seasons[0]}–${at.seasons[at.seasons.length - 1].slice(-2)}`);
  document.getElementById('dateline').textContent = `Lansbury League · All time · ${plural(at.rounds.length, 'round')}, ${span}`;
  document.querySelector('.colophon p').textContent = `Printed from the Music League results of ${plural(at.seasons.length, 'season')}. No Spotify API was harmed.`;

  const build = [
    ['honours', 'Season by Season', renderSeasons], ['table', 'The Numbers', renderNumbers], ['duels', 'Rivalries', renderDuels],
    ['best', 'Best Songs', renderBest], ['lifetime', 'Awards', renderLifetime], ['repeats', 'Old Favourites', renderRepeats],
    ['records', 'The Lair', renderRecords],
  ];
  clear(document.querySelector('.sitenav__list')).append(...build.map(([id, label]) => el('li', null, el('a', { href: `#${id}` }, label))));

  const sections = Object.fromEntries(build.map(([id, , fn]) => [id, fn(ctx)]));
  return { nodes: [renderFront(ctx), ...build.map(([id]) => sections[id].node)], sections };
}

function renderFront({ at, settings }) {
  const artists = topArtists(at);
  const top = artists.top[0];
  const live = at.honours.filter((h) => !h.complete);
  const winners = new Set(at.entries.filter((e) => e.rank === 1).map((e) => e.submitter));
  const comments = at.entries.reduce((t, e) => t + e.comments, 0);
  const everyone = winners.size === at.players.length;

  // The most-entered act is the story, and a better one if they keep losing.
  const the = top && /^the /i.test(top.artist);
  // A headline from data/all-time.csv runs for as long as its artist is top of the list without a win.
  const written = top && !top.wins && settings.headline && settings['headline artist'] === top.artist;
  const headline = written ? settings.headline
    : !top ? 'Every season, added together'
    : top.wins ? `${top.artist}: ${plural(top.count, 'song')}, ${plural(top.wins, 'win')}`
      : `${top.artist} ${the ? 'have' : 'has'} never won a round`;
  const standfirst = [
    top && !top.wins ? `${plural(top.count, 'try', 'tries')} since ${at.seasons[0]}, ${top.count > (artists.top[1]?.count ?? 0) ? 'more than any other act, ' : ''}and nothing to show for it.` : '',
    everyone ? `All ${num(at.players.length)} players have managed at least one.` : `${num(winners.size)} of ${num(at.players.length)} players have won at least one.`,
    live.map((h) => `${h.season} counts up to round ${h.played} of ${h.totalRounds}.`).join(' '),
  ].filter(Boolean).join(' ');

  const tile = (label, value, note) => el('div', { class: 'tile', role: 'listitem' },
    el('p', { class: 'tile__label' }, label), el('p', { class: 'tile__value' }, value), el('p', { class: 'tile__note' }, note));
  return el('section', { class: 'front', 'aria-labelledby': 'front-title' },
    el('h2', { class: 'front__headline', id: 'front-title' }, headline),
    el('p', { class: 'front__standfirst' }, standfirst),
    el('div', { class: 'tiles', role: 'list' },
      tile('Seasons', num(at.seasons.length), `${num(at.seasons.length - live.length)} finished`),
      tile('Rounds', num(at.rounds.length), 'with results in'),
      tile('Songs', num(at.entries.length), `by ${plural(at.players.length, 'player')}`),
      tile('Artists', num(artists.total), top ? `${top.artist} most often` : ''),
      tile('Round winners', `${num(winners.size)} of ${num(at.players.length)}`, everyone ? 'everyone has one' : 'so far'),
      tile('Comments', num(comments), `${one(comments / Math.max(1, at.entries.length))} a song`)));
}

/* --------------------------------------------------------- season by season */

function renderSeasons({ at, seasonLink }) {
  const { node, body } = sectionShell({
    id: 'honours',
    kicker: 'All time · Season by Season',
    title: 'How close did it get?',
    standfirst: 'Each dot is a player’s final total, as a percentage of the winner’s. The box holds the middle half of the league, and the thick line is the median. Tap a dot to follow that player through the years.',
  });
  const name = at.displayName;
  let followed = null;
  const charts = [];
  const follow = (p) => { followed = followed === p ? null : p; charts.forEach((draw) => draw()); };

  for (const h of [...at.honours].reverse()) {
    const [first] = h.table;
    if (!first || !h.spread) continue;
    const runnersUp = h.table.filter((r) => r.place === 2).map((r) => name(r.player));
    const verb = h.complete ? '' : ' so far';
    const host = el('div');
    body.append(el('div', { class: 'spread' },
      el('div', { class: 'spread__head' },
        el('h3', { class: 'spread__year' }, seasonLink(h.season)),
        el('p', { class: 'spread__who' }, playerTag(at, h.leaders[0]), ` ${num(first.total)} points${verb}`),
        el('p', { class: 'spread__gap' }, h.leaders.length > 1
          ? `${joinAnd(h.leaders.map(name))} level at the top`
          : [el('strong', null, `${plural(h.gap, 'point')} (${share(h.gapShare)})`), ` ahead of ${joinAnd(runnersUp)}`])),
      host));
    let width = 0;
    const draw = () => { if (width) clear(host).append(spreadChart(at, h, width, followed, follow)); };
    charts.push(draw);
    onResize(host, (w) => { width = w; draw(); });
  }

  body.append(el('details', { class: 'award__extra' },
    el('summary', null, 'Show everyone’s final positions as a table'),
    el('div', { class: 'table-scroll' }, el('table', { class: 'whatif alltime-table' },
      el('thead', null, el('tr', null, el('th', { scope: 'col' }, 'Player'),
        at.honours.map((h) => el('th', { scope: 'col', class: 'num' }, h.season, h.complete ? '' : ' so far')))),
      el('tbody', null, playerNumbers(at).map(({ player }) => el('tr', null, el('th', { scope: 'row' }, playerTag(at, player)),
        at.honours.map((h) => {
          const r = h.table.find((x) => x.player === player);
          return el('td', { class: 'num' }, r ? `${ordinal(r.place)} · ${num(r.total)}` : '–');
        }))))))));
  return { node };
}

/** One season: a box plot with every player's dot on it, and the gap at the top marked off. */
function spreadChart(at, h, width, followed, follow) {
  const M = { l: 10, r: 10 };
  const H = 86;
  const mid = 42;
  const x = (t) => M.l + t * (width - M.l - M.r);
  const best = h.table[0].total;
  const f = h.spread;
  const g = svg('svg', { viewBox: `0 0 ${width} ${H}`, height: H, role: 'group', 'aria-label': `${h.season}: ${h.table.map((r) => `${at.displayName(r.player)} ${r.total}`).join(', ')}` });
  const line = (x1, y1, x2, y2, cls) => svg('line', { x1, y1, x2, y2, class: cls });
  g.append(
    line(x(f.min), mid, x(f.q1), mid, 'spread__whisker'), line(x(f.q3), mid, x(f.max), mid, 'spread__whisker'),
    line(x(f.min), mid - 7, x(f.min), mid + 7, 'spread__whisker'), line(x(f.max), mid - 7, x(f.max), mid + 7, 'spread__whisker'),
    svg('rect', { x: x(f.q1), y: mid - 15, width: Math.max(1, x(f.q3) - x(f.q1)), height: 30, rx: 3, class: 'spread__box' }),
    line(x(f.median), mid - 15, x(f.median), mid + 15, 'spread__median'));
  const second = h.table.find((r) => r.place === 2);
  if (second && h.leaders.length === 1) {
    g.append(svg('path', { class: 'spread__bracket', d: `M${x(second.total / best)} ${mid - 18}V${mid - 24}H${x(1)}V${mid - 18}` }));
  }
  g.append(svg('g', { class: 'spread__axis', 'aria-hidden': 'true' }, [0, 0.25, 0.5, 0.75, 1].map((t) => svg('text', {
    x: x(t), y: H - 6, 'text-anchor': t === 0 ? 'start' : t === 1 ? 'end' : 'middle',
  }, pct(t)))));
  // Dots that would overlap step off the line: first above it, then below.
  const placed = [];
  const dodge = new Map(h.table.map((r) => {
    const cx = x(r.total / best);
    const cy = [0, -12, 12].map((d) => mid + d).find((y) => placed.every((p) => Math.hypot(p.cx - cx, p.cy - y) >= 12)) ?? mid;
    placed.push({ cx, cy });
    return [r.player, cy];
  }));
  // The followed player goes on last, so their dot is never hidden.
  for (const r of [...h.table].reverse().sort((a, b) => (a.player === followed) - (b.player === followed))) {
    const cx = x(r.total / best);
    const cy = dodge.get(r.player);
    const on = r.player === followed;
    const pick = () => follow(r.player);
    g.append(svg('g', {
      role: 'button', tabindex: 0, 'aria-pressed': String(on), 'aria-label': `${at.displayName(r.player)}: ${ordinal(r.place)}, ${num(r.total)} points`,
      onclick: pick, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(); } },
    },
    svg('title', null, `${at.displayName(r.player)}: ${ordinal(r.place)}, ${num(r.total)} points (${share(r.total / best)})`),
    svg('circle', { cx, cy, r: 11, class: 'spread__hit' }),
    svg('circle', { cx, cy, r: on ? 8 : 6, class: `spread__dot${followed && !on ? ' is-dim' : ''}`, fill: colourVar(at, r.player) })));
    if (on) {
      g.append(svg('text', {
        x: Math.min(Math.max(cx, 4), width - 4), y: 12, class: 'spread__label', 'text-anchor': cx > width * 0.7 ? 'end' : cx < width * 0.3 ? 'start' : 'middle',
      }, `${at.displayName(r.player)}: ${ordinal(r.place)}, ${num(r.total)}`));
    }
  }
  return g;
}

/* ----------------------------------------------------------------- numbers */

function renderNumbers({ at }) {
  const { node, body } = sectionShell({
    id: 'table',
    kicker: 'All time · The Numbers',
    title: 'Everyone’s numbers',
    standfirst: 'All the seasons together, or one at a time. Pick a heading to sort by it.',
  });
  let season = null;
  let sort = { key: 'player', dir: 1 };
  const COLUMNS = [
    { key: 'player', label: 'Player' },
    { key: 'place', label: 'Finished', best: 1, one: true, show: (r) => (r.place ? ordinal(r.place) : '–') },
    { key: 'points', label: 'Points', one: true, show: (r) => num(r.points) },
    { key: 'seasons', label: 'Seasons', all: true },
    { key: 'rounds', label: 'Rounds' },
    { key: 'wins', label: 'Wins' },
    { key: 'winRate', label: 'Win rate', one: true, show: (r) => pct(r.winRate) },
    { key: 'podiums', label: 'Top 3' },
    { key: 'averageFinish', label: 'Avg finish', best: 1, one: true, show: (r) => one(r.averageFinish) },
    { key: 'lasts', label: 'Last places' },
    { key: 'missedVotes', label: 'Missed votes' },
  ];
  const chips = [null, ...[...at.seasons].reverse()].map((s) => ({
    s, b: el('button', { type: 'button', class: 'chip', onclick: () => { season = s; if (!columns().some((c) => c.key === sort.key)) sort = { key: 'player', dir: 1 }; draw(); } }, s || 'All seasons'),
  }));
  const columns = () => COLUMNS.filter((c) => (season ? !c.all : !c.one));
  const table = el('table', { class: 'whatif alltime-table' });
  body.append(el('div', { class: 'chips', role: 'group', 'aria-label': 'Choose a season' }, chips.map((c) => c.b)),
    el('div', { class: 'table-scroll' }, table));

  function draw(focus) {
    for (const c of chips) c.b.setAttribute('aria-pressed', String(c.s === season));
    const rows = playerNumbers(at, season);
    if (sort.key !== 'player') rows.sort((a, b) => sort.dir * (a[sort.key] - b[sort.key])); // ties stay alphabetical
    else if (sort.dir < 0) rows.reverse();
    clear(table).append(
      el('caption', { class: 'visually-hidden' }, `${season || 'All-time'} figures for every player`),
      el('thead', null, el('tr', null, columns().map((c) => {
        const on = c.key === sort.key;
        const btn = el('button', {
          type: 'button', onclick: () => {
            sort = on ? { key: c.key, dir: -sort.dir } : { key: c.key, dir: c.key === 'player' || c.best ? 1 : -1 };
            draw(c.key);
          },
        }, c.label);
        if (focus === c.key) requestAnimationFrame(() => btn.focus());
        return el('th', { scope: 'col', class: c.key === 'player' ? null : 'num', 'aria-sort': on ? (sort.dir > 0 ? 'ascending' : 'descending') : null }, btn);
      }))),
      el('tbody', null, rows.map((r) => el('tr', null, columns().map((c) => (c.key === 'player'
        ? el('th', { scope: 'row' }, playerTag(at, r.player))
        : el('td', { class: `num${c.key === sort.key ? ' whatif__total' : ''}` }, c.show ? c.show(r) : num(r[c.key]))))))));
  }
  draw();
  return { node };
}

/* ------------------------------------------------------------ head to head */

function renderDuels({ at, seasonLink }) {
  const { node, body } = sectionShell({
    id: 'duels',
    kicker: 'All time · Head to Head',
    title: 'The Heated Rivalry Section',
    standfirst: 'Read along a row. Each figure is the percentage of rounds in which that player finished higher than the rival named at the top, counting only rounds they were both in. Tap a square for the record by season.',
  });
  const h = headToHead(at);
  const heated = closestRivalries(at);
  const isHeated = (a, b) => heated.some((c) => (c.player === a && c.rival === b) || (c.player === b && c.rival === a));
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
    el('thead', null, el('tr', null, el('th', { class: 'corner', scope: 'col' }, '% higher than →'),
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
          type: 'button', class: `cell${isHeated(a, b) ? ' cell--heated' : t > 0.55 ? ' is-strong' : ''}`, style: `--t:${t.toFixed(3)}`, 'aria-pressed': 'false',
          'aria-label': `${name(a)} finished higher than ${name(b)} in ${c.above} of ${plural(c.met, 'round')}, ${pct(c.rate)}${isHeated(a, b) ? '. One of the closest rivalries' : ''}`,
          onclick: () => show(c, btn),
        }, pct(c.rate));
        buttons.push(btn);
        return el('td', null, btn);
      }))))));
  body.append(wrap,
    el('div', { class: 'legend-ramp', 'aria-hidden': 'true' }, el('span', null, pct(lo)), el('span', { class: 'ramp' }), el('span', null, `${pct(hi)} of rounds finished higher`),
      heated.length ? [el('span', { class: 'legend-heated' }), el('span', null, 'Closest rivalries')] : null),
    heated.length ? el('div', { class: 'heated' },
      el('h3', null, 'Too close to call'),
      el('ol', { class: 'tally' }, heated.map((c) => el('li', null,
        el('span', { class: 'word-list__rank' }, `${c.place}${heated.some((o) => o !== c && o.place === c.place) ? '=' : ''}`),
        el('div', { class: 'tally__main' }, el('div', { class: 'heated__pair' }, playerTag(at, c.player), ' v ', playerTag(at, c.rival)),
          el('div', { class: 'tally__detail' }, `${plural(c.met, 'round')} together${c.level ? `, ${num(c.level)} level` : ''}`)),
        el('span', { class: 'tally__figure' }, `${num(c.above)}–${num(c.below)}`)))),
      el('p', { class: 'lair-foot' }, `Closest records between players with at least ${RIVAL_ROUNDS} rounds together.`)) : null,
    detail);
  return { node };
}

/* -------------------------------------------------------------- best songs */

function renderBest({ at, roundLink }) {
  const { node, body } = sectionShell({
    id: 'best',
    kicker: 'All time · Best Songs',
    title: 'Everyone’s finest hour',
    standfirst: 'Two ways to rank them. Share is the slice of its round’s points a song took, which suits the smaller early rounds. Points is the plain score, which suits recent seasons, with more voters and more to give.',
  });
  const views = [['Each player’s best', bestOfEachPlayer], ['Each season’s best', bestOfEachSeason], ['Top 10', bestSongs]];
  const list = el('ol', { class: 'tally tally--songs' });
  const measures = [['By share', 'share'], ['By points', 'points']];
  let view = views[0];
  let by = 'share';
  const btns = views.map((v) => el('button', { type: 'button', onclick: () => { view = v; draw(); } }, v[0]));
  const measureBtns = measures.map(([label, key]) => el('button', { type: 'button', onclick: () => { by = key; draw(); } }, label));
  const foot = el('p', { class: 'lair-foot' });
  function draw() {
    btns.forEach((b, i) => b.setAttribute('aria-pressed', String(views[i] === view)));
    measureBtns.forEach((b, i) => b.setAttribute('aria-pressed', String(measures[i][1] === by)));
    foot.textContent = by === 'share' ? `Only rounds with at least ${MIN_SONGS} songs, because tiny rounds give everyone a big share.` : 'Songs level on points are split by their share of the round.';
    clear(list).append(...view[1](at, by).map((e, i) => el('li', null,
      el('span', { class: 'word-list__rank' }, String(i + 1)),
      el('div', { class: 'tally__main' },
        el('span', { class: 'song-ref' }, el('span', { class: 't' }, e.track), ' — ', e.artist, ' ', spotifyLink(e.spotifyLink)),
        el('div', null, playerTag(at, e.submitter)),
        el('div', { class: 'tally__detail' }, roundLink(e), ` · ${e.theme} · ${by === 'share' ? plural(e.points, 'point') : `${share(e.share)} of the points`}, ${plural(e.songs, 'song')} in`)),
      el('span', { class: 'tally__figure' }, by === 'share' ? share(e.share) : num(e.points)))));
  }
  body.append(el('div', { class: 'controls' }, el('div', { class: 'segmented', role: 'group', 'aria-label': 'Show' }, btns),
    el('div', { class: 'segmented', role: 'group', 'aria-label': 'Rank by' }, measureBtns)), list, foot);
  draw();
  return { node };
}

/* ------------------------------------------------------------------ awards */

function renderLifetime({ at, seasonLink, roundLink }) {
  const { node, body } = sectionShell({
    id: 'lifetime',
    kicker: 'All time · The Lansburys',
    title: 'Lifetime achievement awards',
    standfirst: 'For services to the league, good and bad. Ties are shared.',
  });
  body.append(awardGrid(at, lifetimeAwards(at)), wipeoutHall(at, roundLink),
    el('section', { class: 'lineup', 'aria-labelledby': 'years-title' },
      el('h3', { class: 'lineup__title', id: 'years-title' }, 'The Line-Up through the years'),
      el('p', { class: 'award__def' }, 'Everyone’s archetype in each season they’ve played.'),
      el('ul', { class: 'lineup__grid' }, lineUps(at).map(({ player, types }) => el('li', { class: 'lineup__card', style: `--who:${colourVar(at, player)}` },
        el('div', null, el('p', { class: 'lineup__who' }, playerTag(at, player)),
          el('ul', { class: 'years' }, [...types].reverse().map((t) => el('li', { title: t.reason },
            sprite(t.key),
            el('div', null, el('p', { class: 'years__name' }, t.name), seasonLink(t.season, t.season, `players/${encodeURIComponent(player)}`)))))))))));
  return { node };
}

/** Every wipeout round, and everybody who has been caught by one. */
function wipeoutHall(at, roundLink) {
  const { rounds, players, illicit } = wipeouts(at);
  const culprits = [...new Set(illicit.map((v) => v.voter))].map((voter) => ({ voter, votes: illicit.filter((v) => v.voter === voter).length }))
    .sort((a, b) => b.votes - a.votes);
  if (!rounds.length) return null;
  const caught = players.filter((d) => d.out);
  return el('section', { class: 'hall', 'aria-labelledby': 'hall-title' },
    el('h3', { class: 'lineup__title', id: 'hall-title' }, '🌊 The Wipeout Hall of Fame'),
    el('div', { class: 'hall__intro' },
      el('p', { class: 'award__def' }, 'Rounds where one wrong choice was meant to cost you everything. The songs below broke the rule.'),
      illicit.length ? el('div', { class: 'hall__circle' },
        el('p', { class: 'hall__disc' }, el('strong', null, num(illicit.length)), ' ',
          el('span', null, `illicit ${illicit.length === 1 ? 'vote' : 'votes'} to wiped-out songs`)),
        el('p', { class: 'hall__culprits' }, `Worth ${plural(illicit.reduce((t, v) => t + v.points, 0), 'point')}. Cast by ${joinAnd(culprits.map((c) => `${at.displayName(c.voter)} (${c.votes})`))}.`)) : null),
    el('div', { class: 'lair' },
      el('div', { class: 'lair-card' }, el('h4', null, 'Wipeout rounds'),
        el('ul', { class: 'repeats' }, rounds.map((r) => el('li', null,
          el('p', null, el('strong', null, r.theme)),
          el('p', { class: 'meta' }, roundLink(r), ` · ${r.out.length ? `${num(r.out.length)} of ${plural(r.songs, 'song')} wiped out` : `all ${num(r.songs)} survived`}`),
          r.out.map((e) => el('p', { class: 'hall__song' }, playerTag(at, e.submitter), `: ${e.track} — ${e.artist} `, spotifyLink(e.spotifyLink), ` · ${plural(e.points, 'pt')}`)))))),
      el('div', { class: 'lair-card' }, el('h4', null, 'Times wiped out'),
        caught.length ? el('ol', { class: 'tally' }, [...caught].sort((a, b) => b.out - a.out).map((d) => el('li', null,
          el('span', { class: 'word-list__rank' }, String(1 + caught.filter((o) => o.out > d.out).length)),
          el('div', { class: 'tally__main' }, playerTag(at, d.player), el('div', { class: 'tally__detail' }, `in ${plural(d.played, 'wipeout round')}`)),
          el('span', { class: 'tally__figure' }, num(d.out))))) : el('p', { class: 'muted' }, 'Nobody, so far.'),
        caught.length < players.length ? el('p', { class: 'lair-note' }, 'Never been caught: ',
          joinAnd(players.filter((d) => !d.out).map((d) => `${at.displayName(d.player)} (${plural(d.played, 'round')})`)), '.') : null)));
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
  /** One song and how it got on each time. Songs that have won more than once wear a badge, whichever list they're in. */
  const item = (g, { markLast = false, tally = false } = {}) => el('li', { class: g.wins > 1 ? 'repeats__crowned' : null },
    g.wins > 1 ? badge('won-again') : null,
    el('p', null, el('strong', null, g.track), ' — ', g.artist, ' ', spotifyLink(g.spotifyLink)),
    tally ? el('p', { class: 'repeats__tally' }, `${plural(g.wins, 'win')} / ${plural(g.entries.length, 'entry', 'entries')}`) : null,
    el('p', { class: 'meta' }, g.entries.map((e, i) => [i ? ' · ' : '', roundLink(e, `${e.season} R${e.round}`), ` ${at.displayName(e.submitter)}, ${ordinal(e.rank)}${markLast && e.last ? ' (last)' : ''}`]),
      g.loyal ? el('em', null, ` · All ${at.displayName(g.loyal)}.`) : null));
  const often = groups.filter((g) => g.entries.length > 2);
  const twice = groups.filter((g) => g.entries.length === 2);
  // Most wins first, then the fewest entries needed to get them.
  const wonAgain = groups.filter((g) => g.wins > 1).sort((a, b) => b.wins - a.wins || a.entries.length - b.entries.length);

  const songsCard = el('div', { class: 'lair-card' },
    el('h3', null, 'Three times or more'),
    often.length ? el('ul', { class: 'repeats' }, often.map((g) => item(g))) : el('p', { class: 'muted' }, 'No song has been in three times yet.'),
    twice.length
      ? el('details', { class: 'award__extra' }, el('summary', null, `Show the ${plural(twice.length, 'song')} entered twice`), el('ul', { class: 'repeats' }, twice.map((g) => item(g))))
      : null,
    el('h3', { class: 'lair-second' }, 'Songs that have won more than once'),
    wonAgain.length ? el('ul', { class: 'repeats' }, wonAgain.map((g) => item(g, { tally: true }))) : el('p', { class: 'muted' }, 'No song has won twice yet.'),
    el('p', { class: 'lair-foot' }, 'The medal goes to any song that has won more than once. Different versions of a song by the same artist count together.'));

  const { comebacks, falls, nearly } = turnarounds(at);
  const turnCard = el('div', { class: 'lair-card' },
    el('h3', null, 'The Comeback'),
    el('p', { class: 'lair-sub' }, 'Finished last, came back for another go, and won the round.'),
    comebacks.length ? el('ul', { class: 'repeats' }, comebacks.map((g) => item(g, { markLast: true }))) : [
      el('p', null, `No song has managed it yet.${nearly.length ? ` The closest went from last to ${ordinal(nearly[0].to.rank)}:` : ''}`),
      nearly.length ? el('ul', { class: 'repeats' }, nearly.map((g) => item(g, { markLast: true }))) : null],
    el('h3', { class: 'lair-second' }, 'Don’t Call It a Comeback'),
    el('p', { class: 'lair-sub' }, 'Won a round, came back for another go, and finished last.'),
    falls.length ? el('ul', { class: 'repeats' }, falls.map((g) => item(g, { markLast: true }))) : el('p', null, 'No song has fallen that far yet.'));

  const artists = topArtists(at);
  const WINLESS = 5;
  const winless = artists.winless.slice(0, WINLESS);
  const level = artists.winless.slice(WINLESS).filter((a) => a.count === winless[winless.length - 1].count);
  const winsCard = el('div', { class: 'lair-card' },
    el('h3', null, 'Always the Bride'),
    el('p', { class: 'lair-sub' }, 'Artists with the most round wins. Level on wins, the fewest entries goes higher.'),
    el('ol', { class: 'tally' }, artists.winners.map((a) => el('li', null,
      el('span', { class: 'word-list__rank' }, `${a.place}${artists.winners.some((o) => o !== a && o.place === a.place) ? '=' : ''}`),
      el('div', { class: 'tally__main' }, el('strong', null, a.artist),
        el('div', { class: 'tally__detail' }, `from ${plural(a.count, 'entry', 'entries')}: `,
          a.won.map((e, i) => [i ? ', ' : '', e.track, ' (', roundLink(e, `${e.season} R${e.round}`), ')']))),
      el('span', { class: 'tally__figure' }, num(a.wins), el('span', { class: 'visually-hidden' }, a.wins === 1 ? ' win' : ' wins'))))),
    artists.winnersTied ? el('p', { class: 'lair-foot' }, `${plural(artists.winnersTied, 'more artist')} also ${artists.winnersTied === 1 ? 'has' : 'have'} ${plural(artists.winners[artists.winners.length - 1].wins, 'win')}, from more entries.`) : null);
  const artistsCard = el('div', { class: 'lair-card' },
    el('h3', null, 'Most-entered artists'),
    el('ol', { class: 'tally' }, artists.top.map((a, i) => el('li', null,
      el('span', { class: 'word-list__rank' }, String(i + 1)),
      el('div', { class: 'tally__main' }, el('strong', null, a.artist),
        el('div', { class: 'tally__detail' }, `${a.wins ? plural(a.wins, 'win') : 'no wins'} · ${a.fans[0][1] > 1
          ? `most often from ${joinAnd(a.fans.filter((f) => f[1] === a.fans[0][1]).map((f) => at.displayName(f[0])))} (${a.fans[0][1]})`
          : `from ${plural(a.fans.length, 'different player')}`}`)),
      el('span', { class: 'tally__figure' }, num(a.count))))),
    artists.alsoTied ? el('p', { class: 'lair-foot' }, `${plural(artists.alsoTied, 'more artist')} ${artists.alsoTied === 1 ? 'is' : 'are'} level with the last on the list.`) : null,
    winless.length ? el('h3', { class: 'lair-second' }, 'Always the Bridesmaid') : null,
    winless.length ? el('p', { class: 'lair-sub' }, 'Artists with the most entries who have never won a round.') : null,
    winless.length ? el('ol', { class: 'tally' }, winless.map((a) => el('li', null,
      el('span', { class: 'word-list__rank' }, String(1 + winless.filter((o) => o.count > a.count).length)),
      el('div', { class: 'tally__main' }, el('strong', null, a.artist),
        el('div', { class: 'tally__detail' }, 'Best finish: ', ordinal(a.best.rank), ', ', roundLink(a.best), ` with “${a.best.track}”`)),
      el('span', { class: 'tally__figure' }, num(a.count), el('span', { class: 'visually-hidden' }, ' entries'))))) : null,
    level.length ? el('p', { class: 'lair-foot' }, `Also on ${winless[winless.length - 1].count}: ${joinAnd(level.map((a) => a.artist))}.`) : null);

  body.append(el('div', { class: 'lair' }, songsCard, artistsCard, turnCard, winsCard));
  return { node };
}

/* -------------------------------------------------------------------- lair */

function renderRecords({ at, roundLink }) {
  const { node, body } = sectionShell({
    id: 'records',
    kicker: 'All time · Even More Useless Statistics',
    title: 'The Statistician’s Deeper Lair',
    standfirst: 'Down another flight of stairs. Runs and waits carry straight on from one season to the next.',
  });
  const r = records(at);
  const card = (title, sub, list, value, unit) => el('div', { class: 'lair-card' },
    el('h3', null, title), el('p', { class: 'lair-sub' }, sub),
    el('ol', { class: 'tally' }, list.map((d) => el('li', null,
      el('span', { class: 'word-list__rank' }, String(1 + list.filter((o) => value(o) > value(d)).length)),
      el('div', { class: 'tally__main' }, el('div', null, playerTag(at, d.player)),
        el('div', { class: 'tally__detail' }, roundLink(d.from), ' to ', roundLink(d.to))),
      el('span', { class: 'tally__figure' }, num(value(d)), el('span', { class: 'visually-hidden' }, ` ${unit}`))))));
  const titles = mergedTitles(at);
  body.append(el('div', { class: 'lair' },
    card('Hot Streaks', 'Most round wins in a row. Only runs of two or more.', r.winning.filter((d) => d.length > 1), (d) => d.length, 'wins'),
    card('Waiting for a Number Two', 'The longest wait each player has had between two wins, in rounds.', r.waits, (d) => d.gap, 'rounds'),
    wordsCard(titles), titles.languages.length ? languagesCard(titles) : null, renderScrabble(titles),
    renderClues(at, { submissions: at.entries, cases: at.editions.map(({ season, model }) => ({ season, submissions: model.submissions })) })));
  return { node };
}
