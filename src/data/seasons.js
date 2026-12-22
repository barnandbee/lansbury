// Which seasons there are, from data/seasons.csv (`Season,Folder,Quiz,Status`). Pure functions.
// The first row is the current season, not counting one whose `Status` is Preview: that one hasn't started. `Quiz` set to Open on that row puts the quiz tab on every page. A blank folder means the files sit in data/ itself.
import { parseCsv } from './parse.js';

const cell = (r, column) => String(r[column] ?? '').trim();
const isPreview = (r) => /^preview$/i.test(cell(r, 'Status'));
const toSeason = (r) => ({ season: cell(r, 'Season'), folder: cell(r, 'Folder'), path: cell(r, 'Folder') ? `${cell(r, 'Folder')}/` : '' });
const usable = (s) => s.season && /^[\w-]*$/.test(s.folder);

export function readSeasons(text) {
  return parseCsv(text || '').filter((r) => !isPreview(r))
    .map((r) => ({ ...toSeason(r), quizOpen: /^open$/i.test(cell(r, 'Quiz')) }))
    .filter(usable);
}

/** The season that's coming next, or null. It has a preview page and no results. */
export function readUpcoming(text) {
  return parseCsv(text || '').filter(isPreview).map(toSeason).find((s) => usable(s) && s.folder) || null;
}

/** Whether the address asks for the preview (?season=2027). */
export const wantsPreview = (upcoming, search = '') => Boolean(upcoming) && new URLSearchParams(search).get('season') === upcoming.season;

/** The season asked for in the address (?season=2025), or the current one. */
export function pickSeason(seasons, search = '') {
  const wanted = new URLSearchParams(search).get('season');
  return seasons.find((s) => s.season === wanted) || seasons[0] || { season: '', folder: '', path: '' };
}

/** Whether the address asks for the all-time page (?season=all). It needs more than one season to add up. */
export function wantsAllTime(seasons, search = '') {
  return seasons.length > 1 && new URLSearchParams(search).get('season') === 'all';
}

/** Whether the address asks for the quiz (?season=quiz). It's always about the current season. */
export const wantsQuiz = (search = '') => new URLSearchParams(search).get('season') === 'quiz';

/** Address of a season's page, with an optional part of it such as "rounds/19". */
export function seasonHref(seasons, season, hash = '') {
  const page = season === seasons[0]?.season ? './' : `?season=${encodeURIComponent(season)}`;
  return hash ? `${page}#${hash}` : page;
}

/**
 * Palette slot for each player in a season. Anyone in the current season keeps their slot from it;
 * everyone else takes the free slots in order. Slots past the end of the palette fall back to grey.
 */
export function colourSlots(players, current = players) {
  const kept = new Map(current.map((p, i) => [p, i]));
  const used = new Set(players.filter((p) => kept.has(p)).map((p) => kept.get(p)));
  let next = 0;
  return players.map((p) => {
    if (kept.has(p)) return kept.get(p);
    while (used.has(next)) next += 1;
    used.add(next);
    return next;
  });
}
