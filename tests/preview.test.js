import { describe, it, expect } from 'vitest';
import { read, loadRealModel } from './helpers.js';
import { parseCsv, typeSeason } from '../src/data/parse.js';
import { readSeasons, readUpcoming, wantsPreview, pickSeason } from '../src/data/seasons.js';
import { buildAllTime } from '../src/data/alltime.js';
import { racecard } from '../src/data/preview.js';
import { withoutPenalties } from '../src/data/trivia.js';

describe('the season to come', () => {
  const list = 'Season,Folder,Quiz,Status\n2027,2027,,Preview\n2026,,Open,\n2025,2025,,\n';
  it('is kept apart from the seasons with results', () => {
    expect(readSeasons(list).map((s) => s.season)).toEqual(['2026', '2025']);
    expect(readUpcoming(list)).toEqual({ season: '2027', folder: '2027', path: '2027/' });
    expect(pickSeason(readSeasons(list), '').season).toBe('2026');
  });
  it('is only there when a row says so', () => {
    expect(readUpcoming('Season,Folder\n2026,\n2025,2025')).toBeNull();
    expect(readUpcoming('Season,Folder,Quiz,Status\n2027,../x,,Preview')).toBeNull();
    expect(wantsPreview(null, '?season=2027')).toBe(false);
    expect(wantsPreview(readUpcoming(list), '?season=2027')).toBe(true);
    expect(wantsPreview(readUpcoming(list), '?season=2026')).toBe(false);
    expect(wantsPreview(readUpcoming(list), '')).toBe(false);
  });
});

const upcoming = readUpcoming(read('seasons.csv'));
describe.skipIf(!upcoming)('the preview in data/', () => {
  const file = (name) => parseCsv(read(`${upcoming?.path}${name}.csv`));
  const at = buildAllTime(readSeasons(read('seasons.csv')).map(({ season, path }) => ({ season, model: loadRealModel(path) })));
  const runners = racecard(at, file('runners'));

  it('has a headline and something to say', () => {
    const settings = typeSeason(file('preview'));
    for (const key of ['headline', 'standfirst', 'commentary']) expect(settings[key], key).toBeTruthy();
  });
  it('lists last season’s players in alphabetical order, each with a verdict, and mentions them all in the commentary', () => {
    const last = at.editions[at.editions.length - 1].model;
    expect(runners.filter((r) => !r.mystery).map((r) => r.player).sort()).toEqual([...last.players].sort());
    const names = runners.filter((r) => !r.mystery).map((r) => at.displayName(r.player));
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' })));
    for (const r of runners) expect(r.verdict, r.player).toBeTruthy();
    if (runners.some((r) => r.mystery)) expect(runners[runners.length - 1].mystery).toBe(true);
    const { commentary } = typeSeason(file('preview'));
    expect(names.filter((n) => !commentary.includes(n))).toEqual([]);
  });
  it('quotes the full-season table correctly', () => {
    if (at.seasons[at.seasons.length - 1] !== '2026') return;
    const places = Object.fromEntries(withoutPenalties(at.editions[at.editions.length - 1].model).map((r) => [r.player, r.fullPlace]));
    expect(places).toMatchObject({ coultoncm: 1, jonnyleslie89: 3, kevinpaldano: 4, bheaton10: 5, Alex: 7 });
  });
  it('backs up the key trends', () => {
    expect(file('trends').every((t) => t.Trend && t.Detail)).toBe(true);
    if (at.seasons[at.seasons.length - 1] !== '2026') return;
    const wins = (p, season = '2026') => at.entries.filter((e) => e.season === season && e.submitter === p && e.rank === 1).map((e) => e.round);
    const podiums = (p, from, to) => at.entries.filter((e) => e.season === '2026' && e.submitter === p && e.rank <= 3 && e.round >= from && e.round <= to).length;
    // The long wait: rounds since each player's last win.
    expect(['Daniel Anselm', 'kevinpaldano', 'James Spizer', 'coultoncm'].map((p) => 50 - wins(p).pop())).toEqual([33, 20, 14, 0]);
    // Quick out of the blocks.
    const january = new Map();
    for (const e of at.entries.filter((x) => x.season > '2022' && x.rank <= 3)) {
      const { model } = at.editions.find((x) => x.season === e.season);
      if (model.rounds.find((r) => r.round === e.round).date.getUTCMonth() === 0) january.set(e.submitter, [...(january.get(e.submitter) || []), e.rank]);
    }
    expect(january.get('bheaton10')).toHaveLength(9);
    expect(january.get('bheaton10').filter((r) => r === 1)).toHaveLength(3);
    expect([...january].filter(([p, l]) => p !== 'bheaton10' && l.length >= 9)).toEqual([]);
    const tenth = at.editions[at.editions.length - 1].model.standingsByRound.get(10);
    expect([...tenth.values()].filter((r) => r.position === 1).map((r) => r.player)).toEqual(['James Spizer']);
    // The late surge, and running out of puff.
    expect([wins('jonnyleslie89').filter((r) => r <= 40).length, wins('jonnyleslie89').filter((r) => r > 40).length]).toEqual([4, 5]);
    expect([podiums('Alex', 1, 25), podiums('Alex', 26, 50)]).toEqual([3, 7]);
    expect([podiums('kevinpaldano', 1, 25), podiums('kevinpaldano', 26, 50), podiums('kevinpaldano', 41, 50)]).toEqual([12, 4, 0]);
    // The curse of round one: where its winners finished.
    const finished = at.honours.map((h) => at.entries.filter((e) => e.season === h.season && e.round === 1 && e.rank === 1).map((e) => h.table.find((r) => r.player === e.submitter).place));
    expect(finished.slice(1)).toEqual([[3], [5], [2], [11]]);
    expect(finished[0]).toContain(1);
  });
  it('works the form out from last season’s closing rounds', () => {
    if (at.seasons[at.seasons.length - 1] !== '2026') return;
    const of = (p) => runners.find((r) => r.player === p);
    expect(of('jonnyleslie89')).toMatchObject({ place: 1, wins: 9, podiums: 18, best: 1, form: [7, 5, 1, 1, 7] });
    expect(of('Sean')).toMatchObject({ place: 10, wins: 7, podiums: 10, best: 2, form: [null, null, null, 8, null] });
  });
});
