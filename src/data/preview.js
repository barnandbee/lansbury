// The preview of a season that hasn't started: who's expected, and how they got on before. Pure functions
// over the all-time figures (alltime.js) and the CSVs in the season's folder.
import { playerNumbers } from './alltime.js';

const cell = (r, column) => String(r[column] ?? '').trim();

/** How many rounds the form figures go back. */
export const FORM = 5;

/** The racecard, in alphabetical order. A player without a row in last season's results is a newcomer. */
export function racecard(at, rows) {
  const lastYear = at.honours[at.honours.length - 1];
  const recent = at.rounds.filter((r) => r.season === lastYear.season).slice(-FORM);
  const lately = new Map(playerNumbers(at, lastYear.season).map((n) => [n.player, n]));
  return rows.filter((r) => cell(r, 'Player')).map((r) => {
    const player = cell(r, 'Player');
    const n = lately.get(player);
    return {
      player,
      odds: cell(r, 'Odds'),
      doubtful: /^doubtful$/i.test(cell(r, 'Status')),
      verdict: cell(r, 'Verdict'),
      place: n?.place ?? null,
      points: n?.points ?? null,
      wins: n?.wins ?? 0,
      best: Math.min(Infinity, ...at.honours.flatMap((h) => h.table.filter((t) => t.player === player).map((t) => t.place))),
      /** Finishing position in each of last season's closing rounds, oldest first; null for no song. */
      form: recent.map((round) => round.entries.find((e) => e.submitter === player)?.rank ?? null),
    };
  }).sort((a, b) => at.displayName(a.player).localeCompare(at.displayName(b.player), 'en', { sensitivity: 'base' }));
}

/** Everything known about a doubtful runner: what they played last season, and when they stopped. */
export function missingPerson(at, runner, caseFile) {
  const { season, rounds } = at.rounds.reduce((o, r) => (r.season === o.season ? { season: o.season, rounds: [...o.rounds, r] } : { season: r.season, rounds: [r] }), { season: null, rounds: [] });
  const songs = rounds.flatMap((r) => r.entries.filter((e) => e.submitter === runner.player));
  if (!songs.length) return null;
  const last = songs[songs.length - 1];
  const rate = (list) => list.filter((e) => e.rank === 1).length / list.length;
  const everyoneElse = at.players.filter((p) => p !== runner.player)
    .map((p) => rounds.flatMap((r) => r.entries.filter((e) => e.submitter === p))).filter((l) => l.length);
  return {
    season,
    songs: songs.length,
    wins: songs.filter((e) => e.rank === 1).length,
    last,
    /** Rounds played since, without them. */
    since: rounds.filter((r) => r.round > last.round).length,
    /** Won a bigger share of their rounds than anybody else did. */
    bestRate: rate(songs) > 0 && everyoneElse.every((l) => rate(l) < rate(songs)),
    exhibits: caseFile.map((r) => ({ song: songs.find((s) => s.round === Number(cell(r, 'Round'))), note: cell(r, 'Note') })).filter((x) => x.song && x.note),
  };
}
