// Section E: end-of-season awards, all computed from the data.
import { el, svg } from '../util/dom.js';
import { computeAwards } from '../data/awards.js';
import { archetypes } from '../data/archetypes.js';
import { sectionShell, playerTag, spotifyLink, synchronicity, sprite, badge, roundHref, roundName } from './common.js';
import { colourVar } from '../theme/colours.js';

export function renderAwards(model) {
  const { node, body } = sectionShell({
    id: 'awards',
    kicker: 'Section E · The Lansburys',
    title: 'End-of-season awards',
    standfirst: `Worked out from every vote cast${model.lastScoredRound ? ` up to round ${model.lastScoredRound}` : ''}. Ties are shared; no recounts.`,
  });
  const awards = computeAwards(model);
  if (!awards.length) {
    body.append(el('p', { class: 'muted' }, 'Awards will appear once rounds have been played.'));
    return { node };
  }

  body.append(awardGrid(model, awards));
  body.append(lineUp(model));
  return { node };
}

/** The cards themselves, for a season or for the all-time page. */
export function awardGrid(model, awards) {
  const grid = el('div', { class: 'awards' });
  for (const a of awards) {
    const card = el('article', { class: 'award', 'aria-labelledby': `award-${a.key}` },
      el('div', { class: 'award__head' },
        badge(a.key),
        el('div', null,
          el('h3', { class: 'award__title', id: `award-${a.key}` }, a.title),
          el('p', { class: 'award__def' }, a.definition))));
    if (a.podium) {
      card.append(podium(model, a));
    } else if (a.ranking) {
      card.append(ranking(model, a));
    } else if (a.absences) {
      card.append(absenceStrips(model, a));
    } else if (a.attendance) {
      card.append(attendanceRings(model, a));
    } else {
      for (const e of a.entries) card.append(entry(model, e));
      if (a.extra.length) {
        card.append(el('details', { class: 'award__extra' },
          el('summary', null, `Show ${a.extra.length} more tied`),
          a.extra.map((e) => entry(model, e))));
      }
    }
    if (a.note) card.append(awardNote(model, a.note));
    grid.append(card);
  }
  return grid;
}

/** A small award that belongs on another one's card, such as the Pressure Cooker under Photo Finish. */
function awardNote(model, note) {
  return el('div', { class: 'award__note' },
    badge(note.key),
    el('div', null,
      el('h4', null, note.title),
      el('p', { class: 'award__def' }, note.definition),
      note.entries.map((e) => entry(model, e))));
}

/** Every player's archetype, in alphabetical order. Sits under the awards grid, full width. */
function lineUp(model) {
  const types = archetypes(model);
  const players = [...types.keys()].sort((a, b) => model.displayName(a).localeCompare(model.displayName(b), 'en', { sensitivity: 'base' }));
  return el('section', { class: 'lineup', 'aria-labelledby': 'lineup-title' },
    el('h3', { class: 'lineup__title', id: 'lineup-title' }, 'The Line-Up'),
    el('p', { class: 'award__def' }, 'Everyone gets an archetype, borrowed from music, sport, art and literature. No two players share one.'),
    el('ul', { class: 'lineup__grid' }, players.map((p) => {
      const t = types.get(p);
      return el('li', { class: 'lineup__card', style: `--who:${colourVar(model, p)}` },
        sprite(t.key),
        el('div', null,
          el('p', { class: 'lineup__who' }, el('a', { href: `#players/${encodeURIComponent(p)}` }, playerTag(model, p))),
          el('p', { class: 'lineup__name' }, t.name),
          el('p', { class: 'lineup__tagline' }, t.tagline),
          el('p', { class: 'lineup__reason' }, t.reason),
          synchronicity(t.lansbury)));
    }), el('li', { class: 'lineup__card lineup__card--key' },
      sprite('key'),
      el('div', null,
        el('p', { class: 'lineup__name' }, 'How they’re picked'),
        el('p', { class: 'lineup__reason' },
          'Each archetype measures one thing about how they play, such as wins, second places or points given to the eventual winner. '
          + 'Everyone is compared with the rest of the league and gets the one they stand out for most.')))));
}

function entry(model, e) {
  const who = e.players
    ? el('p', { class: 'award__who' }, playerTag(model, e.players[0]), ' & ', playerTag(model, e.players[1]))
    : e.player ? el('p', { class: 'award__who' }, playerTag(model, e.player)) : null;
  const song = e.song
    ? el('p', { class: 'award__detail', style: 'color:var(--ink)' },
      el('strong', null, e.song.track), ' — ', e.song.artist, ' ', spotifyLink(e.song.spotifyLink),
      el('br'), el('a', { href: roundHref(model, e.song), class: 'muted', style: 'font-size:13px' }, `${roundName(model, e.song)}: ${e.song.theme}`))
    : null;
  const artist = e.artist ? el('p', { class: 'award__who' }, e.artist) : null;
  const songs = e.showSongs && e.songs?.length
    ? el('ul', { class: 'award__songs' }, e.songs.map((sg) => el('li', null,
      el('strong', null, sg.track), ' — ', sg.artist, ' ', spotifyLink(sg.spotifyLink),
      el('span', { class: 'meta' },
        `by ${model.displayName(sg.submitter)} · `,
        el('a', { href: roundHref(model, sg) }, `${roundName(model, sg)}: ${sg.theme}`)))))
    : null;
  const round = !e.song && e.round ? el('p', { class: 'award__detail' }, el('a', { href: roundHref(model, e) }, `${roundName(model, e)}: ${e.theme}`)) : null;
  return el('div', { class: 'award__entry' },
    el('p', { class: 'award__figure' }, e.figure),
    artist, who, song, round,
    e.detail ? el('p', { class: 'award__detail' }, e.detail) : null,
    songs);
}

/** Everyone on the list, with a bar in their colour. */
function ranking(model, a) {
  const max = Math.max(1, ...a.ranking.map((d) => d.value));
  return el('ol', { class: 'ranking', 'aria-label': a.title }, a.ranking.map((d) => el('li', null,
    el('span', { class: 'ranking__who' }, playerTag(model, d.player)),
    el('span', { class: 'ranking__bar', style: `color:${colourVar(model, d.player)}`, 'aria-hidden': 'true' },
      el('span', { style: `width:${(d.value / max) * 100}%` })),
    el('span', { class: 'ranking__fig' }, d.figure),
    el('span', { class: 'ranking__detail' }, d.detail))));
}

/** One strip per player, one square per round; filled squares are rounds with no song. */
function absenceStrips(model, a) {
  const { rounds, rows } = a.absences;
  const list = el('ol', { class: 'absences', 'aria-label': a.title }, rows.map((d) => {
    const missed = new Set(d.missed);
    return el('li', null,
      el('span', { class: 'absences__who' }, playerTag(model, d.player)),
      el('span', { class: 'absences__fig' }, d.figure),
      el('span', {
        class: 'absences__strip', style: `color:${colourVar(model, d.player)};grid-template-columns:repeat(${rounds.length}, minmax(0, 1fr))`,
        role: 'img',
        'aria-label': d.value ? `Missed rounds ${d.missed.join(', ')}` : `Submitted in all ${rounds.length} rounds`,
      }, rounds.map((r) => el('span', { 
        class: missed.has(r) ? 'is-missed' : r <= d.joinedAfter ? 'is-before' : '',
        title: `Round ${r}${missed.has(r) ? ': no song' : r <= d.joinedAfter ? ': not in the league yet' : ''}`,
      }))));
  }));
  const axis = el('div', { class: 'absences__axis', 'aria-hidden': 'true' },
    el('span', null, `Round ${rounds[0]}`), el('span', null, `Round ${rounds[rounds.length - 1]}`));
  return el('div', null, list, axis);
}

/** A full ring per ever-present player: every round accounted for. */
function attendanceRings(model, a) {
  const { total, rows, note } = a.attendance;
  const R = 26;
  const list = el('ul', { class: 'attendance' }, rows.map((d) => el('li', null,
    svg('svg', { viewBox: '0 0 64 64', class: 'attendance__ring', style: `color:${colourVar(model, d.player)}`, 'aria-hidden': 'true' },
      svg('circle', { cx: 32, cy: 32, r: R, fill: 'none', stroke: 'currentColor', 'stroke-width': 7 }),
      d.votedEvery ? svg('circle', { cx: 32, cy: 32, r: R - 7, fill: 'currentColor', opacity: 0.16 }) : null,
      svg('text', { x: 32, y: 31, 'text-anchor': 'middle', class: 'attendance__num' }, String(d.rounds)),
      svg('text', { x: 32, y: 43, 'text-anchor': 'middle', class: 'attendance__of' }, `of ${d.rounds}`)),
    el('span', { class: 'attendance__who' }, playerTag(model, d.player)),
    el('span', { class: 'attendance__note' }, d.note))));
  return el('div', null, list,
    el('p', { class: 'attendance__key' }, note || `Every ring is ${total} rounds out of ${total}${rows.some((d) => d.rounds < total) ? ', or every round since joining' : ''}. A shaded centre means they never missed a vote either.`));
}

const PLACE = ['1st', '2nd', '3rd'];

/** Top three on a podium. The list stays in 1-2-3 order for screen readers; CSS puts 1st in the middle. */
const MEDAL = ['🥇', '🥈', '🥉'];
const MEDAL_NAME = ['Gold', 'Silver', 'Bronze'];

function podium(model, a) {
  const list = el('ol', { class: `podium podium--${a.podium.length}${a.medals ? ' podium--medals' : ''}`, 'aria-label': `${a.title}: top three` });
  for (const step of a.podium) {
    const joint = step.entries.length > 1;
    list.append(el('li', { class: `podium__step podium__step--${step.place}` },
      el('div', { class: 'podium__names' }, step.entries.map((e) => el('div', { class: 'podium__entry' },
        e.song
          ? el('p', { class: 'podium__song' }, el('strong', null, e.song.track), ' ', spotifyLink(e.song.spotifyLink))
          : null,
        e.player ? el('p', { class: 'podium__who' }, playerTag(model, e.player)) : null,
        e.song ? el('p', { class: 'podium__meta' }, el('a', { href: roundHref(model, e.song) }, roundName(model, e.song))) : null))),
      el('p', { class: 'podium__figure' }, step.entries[0].figure),
      el('div', { class: 'podium__block', 'aria-hidden': 'true' }, `${joint ? '=' : ''}${a.medals ? MEDAL[step.place - 1] : step.place}`),
      el('span', { class: 'visually-hidden' }, a.medals
        ? `${joint ? 'Joint ' : ''}${MEDAL_NAME[step.place - 1]} medal`
        : `${joint ? 'Joint ' : ''}${PLACE[step.place - 1]} place`)));
  }
  return list;
}
