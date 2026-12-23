// The preview of a season that hasn't started: who's expected, and how they got on before. Pure functions
// over the all-time figures (alltime.js) and the CSVs in the season's folder.
import { playerNumbers } from './alltime.js';

const cell = (r, column) => String(r[column] ?? '').trim();

/** How many rounds the form figures go back. */
export const FORM = 5;

/** Everyone expected, in alphabetical order, with any mystery entrants last. */
export function racecard(at, rows) {
  const lastYear = at.honours[at.honours.length - 1];
  const recent = at.rounds.filter((r) => r.season === lastYear.season).slice(-FORM);
  const lately = new Map(playerNumbers(at, lastYear.season).map((n) => [n.player, n]));
  return rows.filter((r) => cell(r, 'Player')).map((r) => {
    const player = cell(r, 'Player');
    const n = lately.get(player);
    return {
      player,
      unconfirmed: /^unconfirmed$/i.test(cell(r, 'Status')),
      /** Somebody new whose name isn't known yet. */
      mystery: /^new$/i.test(cell(r, 'Status')),
      verdict: cell(r, 'Verdict'),
      place: n?.place ?? null,
      points: n?.points ?? null,
      wins: n?.wins ?? 0,
      podiums: n?.podiums ?? 0,
      best: Math.min(Infinity, ...at.honours.flatMap((h) => h.table.filter((t) => t.player === player).map((t) => t.place))),
      /** Finishing position in each of last season's closing rounds, oldest first; null for no song. */
      form: recent.map((round) => round.entries.find((e) => e.submitter === player)?.rank ?? null),
    };
  }).sort((a, b) => a.mystery - b.mystery || at.displayName(a.player).localeCompare(at.displayName(b.player), 'en', { sensitivity: 'base' }));
}
