import { describe, it, expect } from 'vitest';
import expected from './expected-totals.json' with { type: 'json' };
import { loadRealModel } from './helpers.js';
import { checkConsistency, totalsFromSubmissions, totalsFromStandings } from '../src/data/validate.js';

const model = loadRealModel();
const expectedPlayers = Object.keys(expected.totals).sort();
const sameLeague = expectedPlayers.join('|') === [...model.players].sort().join('|')
  && model.standingsByRound.has(expected.round);

describe('data files agree with each other', () => {
  it('passes every consistency check', () => {
    const result = checkConsistency(model);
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
