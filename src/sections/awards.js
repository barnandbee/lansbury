// Section E: end-of-season awards, all computed from the data.
import { el } from '../util/dom.js';
import { computeAwards } from '../data/awards.js';
import { sectionShell, playerTag, spotifyLink } from './common.js';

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

  const grid = el('div', { class: 'awards' });
  for (const a of awards) {
    const card = el('article', { class: 'award', 'aria-labelledby': `award-${a.key}` },
      el('h3', { class: 'award__title', id: `award-${a.key}` }, a.title),
      el('p', { class: 'award__def' }, a.definition));
    for (const e of a.entries) card.append(entry(model, e));
    if (a.more) card.append(el('p', { class: 'award__more' }, `…and ${a.more} more tied.`));
    grid.append(card);
  }
  body.append(grid);
  return { node };
}

function entry(model, e) {
  const who = e.players
    ? el('p', { class: 'award__who' }, playerTag(model, e.players[0]), ' & ', playerTag(model, e.players[1]))
    : e.player ? el('p', { class: 'award__who' }, playerTag(model, e.player)) : null;
  const song = e.song
    ? el('p', { class: 'award__detail', style: 'color:var(--ink)' },
      el('strong', null, e.song.track), ' — ', e.song.artist, ' ', spotifyLink(e.song.spotifyLink),
      el('br'), el('a', { href: `#rounds/${e.song.round}`, class: 'muted', style: 'font-size:13px' }, `Round ${e.song.round}: ${e.song.theme}`))
    : null;
  const artist = e.artist ? el('p', { class: 'award__who' }, e.artist) : null;
  const round = !e.song && e.round ? el('p', { class: 'award__detail' }, el('a', { href: `#rounds/${e.round}` }, `Round ${e.round}: ${e.theme}`)) : null;
  return el('div', { class: 'award__entry' },
    el('p', { class: 'award__figure' }, e.figure),
    artist, who, song, round,
    e.detail ? el('p', { class: 'award__detail' }, e.detail) : null);
}
