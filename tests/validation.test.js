import { describe, it, expect } from 'vitest';
import expected from './expected-totals.json' with { type: 'json' };
import { loadRealModel, read } from './helpers.js';
import { readSeasons, pickSeason, colourSlots } from '../src/data/seasons.js';
import { checkConsistency, totalsFromSubmissions, totalsFromStandings } from '../src/data/validate.js';

const model = loadRealModel();
const expectedPlayers = Object.keys(expected.totals).sort();
const sameLeague = expectedPlayers.join('|') === [...model.players].sort().join('|')
  && model.standingsByRound.has(expected.round);

const seasons = readSeasons(read('seasons.csv'));

describe('data files agree with each other', () => {
  it.each(seasons)('passes every consistency check: $season', ({ path }) => {
    const result = checkConsistency(loadRealModel(path));
    expect(result.issues).toEqual([]);
    expect(result.ok).toBe(true);
  });
});

describe.skipIf(!sameLeague)(`final totals after round ${expected.round} (Lansbury League MMXXVI)`, () => {
  it('submissions.csv Points summed per submitter match the published totals', () => {
    const totals = Object.fromEntries(totalsFromSubmissions(model, expected.round));
    expect(totals).toEqual(expected.totals);
  });

  it(`standings.csv Total points after round ${expected.round} match the published totals`, () => {
    const totals = Object.fromEntries(totalsFromStandings(model, expected.round));
    expect(totals).toEqual(expected.totals);
  });
});

describe('seasons', () => {
  it.each(seasons)('has commentary for every finished round, and language tags that match real songs: $season', ({ path }) => {
    const m = loadRealModel(path);
    expect(m.scoredRounds.filter((r) => !m.commentary.has(r))).toEqual([]);
    const songs = new Set(m.submissions.map((x) => `${x.track}|${x.artist}`));
    expect(m.languages.filter((l) => l.track && !songs.has(`${l.track}|${l.artist}`))).toEqual([]);
    expect([...m.wipeouts.players].filter((w) => !m.didSubmit(Number(w.split('|')[0]), w.split('|')[1]))).toEqual([]);
  });
  it('reads the points per voter from the votes', () => {
    const expectedBallots = { 2022: 10, 2023: 10, 2024: 15, 2025: 15, 2026: 20 };
    for (const s of seasons) expect([s.season, loadRealModel(s.path).ballotPoints]).toEqual([s.season, expectedBallots[s.season]]);
  });
  it('reads the list, with the current season first', () => {
    expect(seasons[0]).toEqual({ season: '2026', folder: '', path: '', quizOpen: false });
    const two = readSeasons('Season,Folder\n2026,\n2025,2025\nbad,../x\n');
    expect(two.map((s) => s.path)).toEqual(['', '2025/']);
    expect(pickSeason(two, '?season=2025').season).toBe('2025');
    expect(pickSeason(two, '?season=1999').season).toBe('2026');
    expect(pickSeason([], '').path).toBe('');
  });
  it('keeps the colours of returning players and never doubles up', () => {
    expect(colourSlots(['a', 'b', 'c'])).toEqual([0, 1, 2]);
    expect(colourSlots(['b', 'new', 'z', 'zoe'], ['a', 'b', 'z'])).toEqual([1, 0, 2, 3]);
  });
});
