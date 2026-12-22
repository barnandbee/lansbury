// Section D: player profiles.
import { el, svg, clear, onResize } from '../util/dom.js';
import { num, one, plural, pct, ordinal } from '../util/format.js';
import { allProfiles, finishCounts } from '../data/stats.js';
import { archetypes } from '../data/archetypes.js';
import { colourVar } from '../theme/colours.js';
import { sectionShell, playerTag, songRef, setHash, synchronicity, sprite } from './common.js';

const STYLE_TEXT = {
  spreader: 'Spreads the love',
  balanced: 'Middle of the road',
  piler: 'Picks favourites',
};

export function renderPlayers(model) {
  const { node, body } = sectionShell({
    id: 'players',
    kicker: 'Section D · Player Profiles',
    title: 'The players',
    standfirst: 'Everyone’s season in numbers. Averages only count the rounds each person actually played.',
  });
  // Players listed alphabetically by display name.
  const profiles = allProfiles(model).sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
  if (!profiles.length) {
    body.append(el('p', { class: 'muted' }, 'No players yet.'));
    return { node };
  }
  const byPlayer = new Map(profiles.map((p) => [p.player, p]));
  const types = archetypes(model);
  // League-average ballot shape, for comparison.
  const styled = profiles.filter((p) => p.style);
  const width = Math.max(0, ...styled.map((p) => p.style.shape.length));
  const leagueShape = Array.from({ length: width }, (_, i) => styled.reduce((t, p) => t + (p.style.shape[i] || 0), 0) / (styled.length || 1));

  let current = profiles[0].player;
  const chips = el('div', { class: 'chips', role: 'group', 'aria-label': 'Choose a player' });
  const chipBtns = profiles.map((p) => {
    const b = el('button', { type: 'button', class: 'chip', 'aria-pressed': 'false', onclick: () => show(p.player, { updateHash: true }) },
      el('span', { class: 'swatch', style: `color:${colourVar(model, p.player)}`, 'aria-hidden': 'true' }),
      p.name);
    b.dataset.player = p.player;
    chips.append(b);
    return b;
  });
  const view = el('div', { class: 'profile', 'aria-live': 'polite' });
  body.append(finishes(model, profiles), chips, view);

  function show(player, { updateHash = false } = {}) {
    const p = byPlayer.get(player) || profiles.find((x) => x.name === player);
    if (!p) return;
    current = p.player;
    chipBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.player === current)));
    if (updateHash) setHash(`players/${current}`);
    renderProfile(p);
  }

  function wipeoutNote(p) {
    const rounds = model.wipeouts.rounds;
    if (!rounds.length) return 'no wipeout rounds yet';
    const which = rounds.length === 1 ? `round ${rounds[0]}` : 'wipeout rounds';
    if (!p.wipeoutRounds.length) return `didn’t play ${which}`;
    if (p.wipedOut.length) return `wiped out in round${p.wipedOut.length > 1 ? 's' : ''} ${p.wipedOut.join(', ')}`;
    return `survived ${which}`;
  }

  function renderProfile(p) {
    clear(view);
    const colour = colourVar(model, p.player);
    const left = p.lastRound !== null && p.lastRound < model.lastScoredRound - 5;
    const sub = [
      p.position ? `${ordinal(p.position)} of ${profiles.length}` : null,
      `${num(p.total)} points after round ${p.afterRound}`,
      left ? `played rounds ${p.firstRound}–${p.lastRound}, then left the league` : null,
    ].filter(Boolean).join(' · ');

    view.append(el('div', { class: 'profile__head' },
      el('h3', { class: 'profile__name' }, el('span', { class: 'swatch', style: `color:${colour}`, 'aria-hidden': 'true' }), p.name),
      el('p', { class: 'profile__sub' }, sub)));

    const type = types.get(p.player);
    if (type) {
      view.append(el('div', { class: 'archetype', style: `--who:${colour}` },
        sprite(type.key),
        el('div', null,
          el('p', { class: 'archetype__label' }, 'Archetype'),
          el('p', { class: 'archetype__name' }, type.name),
          el('p', { class: 'archetype__tagline' }, type.tagline),
          el('p', { class: 'archetype__reason' }, type.reason),
          synchronicity(type.lansbury))));
    }

    const stat = (label, value, noteText) => el('div', { class: 'stat' },
      el('p', { class: 'stat__label' }, label), el('p', { class: 'stat__value' }, value), noteText ? el('p', { class: 'stat__note' }, noteText) : null);
    view.append(el('div', { class: 'stats' },
      stat('Rounds played', `${p.roundsPlayed}`, `of ${p.roundsAvailable}${p.joinedAfter ? ` · joined after round ${p.joinedAfter}` : ''}${p.missedRounds.length ? ` · missed ${p.missedRounds.length}` : ''}`),
      stat('Round wins', `${p.wins.length}`, p.wins.length ? `round${p.wins.length > 1 ? 's' : ''} ${p.wins.map((s) => s.round).join(', ')}` : 'not yet'),
      stat('Podiums', `${p.podiums.length}`, 'top-three finishes'),
      stat('Average finish', one(p.averageFinish), p.averageField ? `in fields of ~${Math.round(p.averageField)}` : ''),
      stat('Points per round', one(p.averagePoints), `${one(p.averageVotesEarned)} earned from votes`),
      stat('When they voted', p.averagePointsVoted === null ? '–' : one(p.averagePointsVoted),
        p.roundsVoted === p.roundsPlayed ? `points a round · voted every round` : `points a round, over the ${p.roundsVoted} rounds they also voted in`),
      stat('No-vote penalties', `${p.penalties.length}`, p.penalties.length ? `${plural(p.penaltyPointsLost, 'point')} wiped (rounds ${p.penalties.join(', ')})` : 'always voted'),
      stat('Comments received', num(p.commentsReceived), `and ${num(p.commentsGiven)} written`),
      // A finished season with no wipeout rounds has nothing to show here.
      model.wipeouts.rounds.length || model.lastScoredRound < model.totalRounds
        ? stat('Wipeouts', `${p.wipedOut.length}/${p.wipeoutRounds.length}`, wipeoutNote(p)) : null,
      stat('Voting style', p.style ? STYLE_TEXT[p.style.label] : '–', p.style ? `${one(p.style.songsPerRound)} songs a round` : '')));

    // Season strip
    const strip = el('div');
    view.append(el('div', { class: 'profile__strip' }, el('h4', null, 'Round by round'), strip,
      el('p', { class: 'muted', style: 'font-size:13px;margin:4px 0 0' }, 'Bar height is points scored that round. ⚠ marks a no-vote penalty (points earned shown hollow); a gap means no song submitted.')));
    onResize(strip, (w) => drawStrip(strip, w, p, colour));

    // Best / worst, fans / favourites
    const songsList = (songs) => el('ul', { class: 'mini-list' }, songs.map((s) => el('li', null,
      songRef(model, s), el('span', { class: 'fig' }, s.didNotVote ? `0 (earned ${s.pointsBeforePenalty})` : plural(s.points, 'pt')))));
    const peopleList = (cells, key) => el('ol', { class: 'mini-list' }, cells.slice(0, 3).map((c) => el('li', null,
      playerTag(model, c[key]),
      el('span', { class: 'fig' }, plural(c.points, 'pt')),
      el('span', { class: 'sub' }, `${one(c.perRound)} a round over ${plural(c.sharedRounds, 'shared round')}`))));

    view.append(el('div', { class: 'columns' },
      el('div', null, el('h4', null, p.bestSongs.length > 1 ? 'Best rounds' : 'Best round'), songsList(p.bestSongs.slice(0, 3))),
      el('div', null, el('h4', null, p.worstSongs.length > 1 ? 'Worst rounds' : 'Worst round'), songsList(p.worstSongs.slice(0, 3)))));

    view.append(el('div', { class: 'columns' },
      el('div', null, el('h4', null, 'Biggest fans'), p.fans.length ? peopleList(p.fans, 'voter') : el('p', { class: 'muted' }, 'No votes yet.')),
      el('div', null, el('h4', null, 'Rewards most'), p.favourites.length ? peopleList(p.favourites, 'submitter') : el('p', { class: 'muted' }, 'Hasn’t voted yet.'))));

    // Voting style
    const ballot = el('div');
    const artists = p.artists.filter((a) => a.count > 1);
    view.append(el('div', { class: 'columns' },
      el('div', null,
        el('h4', null, `How they split ${model.ballotPoints} points`),
        p.style ? el('p', { style: 'margin:0 0 6px' },
          `${STYLE_TEXT[p.style.label]}: points go to ${one(p.style.songsPerRound)} songs a round on average (league median ${one(p.style.leagueMedian)}), and their favourite gets ${pct(p.style.topShare)}.`
          + (p.style.allIn ? ` Went all-in on one song ${plural(p.style.allIn, 'time')}.` : '')) : el('p', { class: 'muted' }, 'No votes recorded.'),
        ballot),
      el('div', null,
        el('h4', null, 'Most-submitted artists'),
        artists.length
          ? el('ul', { class: 'mini-list' }, artists.slice(0, 5).map((a) => el('li', null, el('span', null, a.artist), el('span', { class: 'fig' }, `×${a.count}`))))
          : el('p', { class: 'muted' }, `Never submitted the same artist twice in ${plural(p.roundsPlayed, 'round')}.`))));
    if (p.style) onResize(ballot, (w) => drawBallot(ballot, w, p.style.shape, leagueShape, colour));

    // Every song
    view.append(el('details', { class: 'all-songs' },
      el('summary', null, `All ${plural(p.songs.length, 'song')}`),
      el('ul', { class: 'mini-list' }, p.songs.map((s) => el('li', null,
        songRef(model, s),
        el('span', { class: 'fig' }, `${ordinal(s.rank)} · ${s.didNotVote ? '0 ⚠' : `${s.points} pts`}`))))));
  }

  function drawStrip(container, w, p, colour) {
    const rounds = model.scoredRounds;
    const h = 72;
    const pad = { l: 22, r: 4, t: 8, b: 14 };
    const max = Math.max(10, ...model.submissions.map((s) => s.pointsBeforePenalty));
    const bw = (w - pad.l - pad.r) / Math.max(1, rounds.length);
    const yScale = (v) => (h - pad.b) - (v / max) * (h - pad.t - pad.b);
    const byRound = new Map(p.songs.map((s) => [s.round, s]));
    const root = svg('svg', { class: 'spark', viewBox: `0 0 ${w} ${h}`, width: w, height: h, role: 'img',
      'aria-label': `${p.name}'s points in each round. Best ${Math.max(0, ...p.songs.map((s) => s.points))}.` });
    root.append(svg('line', { x1: pad.l, x2: w - pad.r, y1: h - pad.b, y2: h - pad.b, stroke: 'var(--axis)' }));
    root.append(svg('text', { x: pad.l - 4, y: yScale(max), dy: '0.32em', 'text-anchor': 'end' }, String(max)));
    root.append(svg('text', { x: pad.l - 4, y: h - pad.b, dy: '0.32em', 'text-anchor': 'end' }, '0'));
    rounds.forEach((r, i) => {
      const s = byRound.get(r);
      const x0 = pad.l + i * bw + Math.min(1, bw * 0.15);
      const bwi = Math.max(1, bw - Math.min(2, bw * 0.3));
      if (s) {
        const v = s.didNotVote ? s.pointsBeforePenalty : s.points;
        const g = svg('g', { style: `color:${colour}` });
        g.append(svg('rect', {
          x: x0, y: yScale(v), width: bwi, height: Math.max(1, (h - pad.b) - yScale(v)), rx: Math.min(2, bwi / 2),
          fill: s.didNotVote ? 'none' : 'currentColor', stroke: s.didNotVote ? 'var(--accent)' : 'none', 'stroke-width': 1,
        }));
        if (s.didNotVote) g.append(svg('text', { x: x0 + bwi / 2, y: yScale(v) - 3, 'text-anchor': 'middle', style: 'fill:var(--accent)' }, '⚠'));
        g.append(svg('title', null, `Round ${r}: ${s.track} — ${s.didNotVote ? `0 points (earned ${s.pointsBeforePenalty}, didn't vote)` : `${s.points} points, ${ordinal(s.rank)}`}`));
        root.append(g);
      }
      if (r === rounds[0] || r % 10 === 0) root.append(svg('text', { x: x0 + bwi / 2, y: h - 2, 'text-anchor': 'middle' }, String(r)));
    });
    clear(container).append(root);
  }

  function drawBallot(container, w, shape, league, colour) {
    const n = Math.min(10, Math.max(shape.length, league.length));
    const h = 110;
    const pad = { l: 22, r: 4, t: 10, b: 18 };
    const max = Math.max(1, ...shape, ...league);
    const bw = (Math.min(w, 420) - pad.l - pad.r) / n;
    const y = (v) => (h - pad.b) - (v / max) * (h - pad.t - pad.b);
    const root = svg('svg', { class: 'ballot', viewBox: `0 0 ${w} ${h}`, width: w, height: h, role: 'img',
      'aria-label': `Average points given to their favourite song: ${one(shape[0])}; second: ${one(shape[1] || 0)}; third: ${one(shape[2] || 0)}.` });
    root.append(svg('line', { x1: pad.l, x2: pad.l + n * bw, y1: h - pad.b, y2: h - pad.b, stroke: 'var(--axis)' }));
    for (let i = 0; i < n; i++) {
      const x0 = pad.l + i * bw + 2;
      const v = shape[i] || 0;
      root.append(svg('rect', { x: x0, y: y(v), width: bw - 4, height: Math.max(0, (h - pad.b) - y(v)), rx: 2, fill: colour }));
      const lv = league[i] || 0;
      root.append(svg('line', { x1: x0 - 1, x2: x0 + bw - 3, y1: y(lv), y2: y(lv), stroke: 'var(--ink)', 'stroke-width': 1.5, 'stroke-dasharray': '3 2' }));
      root.append(svg('text', { x: x0 + (bw - 4) / 2, y: h - 5, 'text-anchor': 'middle' }, ordinal(i + 1)));
    }
    root.append(svg('text', { x: pad.l - 4, y: y(max), dy: '0.32em', 'text-anchor': 'end' }, String(Math.round(max))));
    const legend = el('p', { class: 'muted', style: 'font-size:12.5px;margin:2px 0 0;font-family:var(--sans)' },
      'Bars: average points to their 1st, 2nd, 3rd… favourite each round. Dashes: league average.');
    clear(container).append(root, legend);
  }

  show(current);
  return { node, show: (arg) => show(arg) };
}

/** Where everyone finished: one stack of blocks per position, one block per round. */
function finishes(model, profiles) {
  const { places, rows } = finishCounts(model);
  if (!rows.length) return null;
  const byPlayer = new Map(rows.map((d) => [d.player, d]));
  return el('section', { class: 'finishes', 'aria-labelledby': 'finishes-title' },
    el('h3', { id: 'finishes-title' }, 'Where everyone finished'),
    el('p', { class: 'finishes__intro' }, 'One block for every round finished in that position. Joint places count for everyone in them, and only the busiest rounds have the lowest positions.'),
    el('table', { class: 'finishes__table' },
      el('thead', null, el('tr', null, el('th', { scope: 'col' }, el('span', { class: 'visually-hidden' }, 'Player')),
        Array.from({ length: places }, (_, i) => el('th', { scope: 'col' }, ordinal(i + 1))))),
      el('tbody', null, profiles.filter((p) => byPlayer.has(p.player)).map((p) => el('tr', { style: `--player:${colourVar(model, p.player)}` },
        el('th', { scope: 'row' }, playerTag(model, p.player)),
        byPlayer.get(p.player).counts.map((c) => el('td', null, c
          ? [el('span', { class: 'finishes__count' }, num(c)), el('span', { class: 'finishes__stack', style: `--n:${c}`, 'aria-hidden': 'true' })]
          : el('span', { class: 'visually-hidden' }, '0'))))))));
}
