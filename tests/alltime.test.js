import { describe, it, expect } from 'vitest';
import { loadRealModel, read } from './helpers.js';
import { modelFromTexts } from '../src/data/model.js';
import { readSeasons } from '../src/data/seasons.js';
import {
  buildAllTime, allTimeTable, headToHead, bestSongs, bestOfEachSeason, repeatSongs, topArtists, records, matchKey,
} from '../src/data/alltime.js';

/**
 * A tiny season. Each round is a list of [player, track, points], best first.
 * `rounds` can list more rounds than were played.
 */
function season(played, rounds = played.length) {
  const totals = {};
  const sub = [];
  const votes = [];
  const stand = [];
  played.forEach((songs, i) => {
    const r = i + 1;
    songs.forEach(([p, track, pts, missed], k) => {
      totals[p] = (totals[p] || 0) + (missed ? 0 : pts);
      sub.push([r, 'T', k + 1, track, 'Artist', p, missed ? 0 : pts, pts, missed ? 'Yes' : '', 1, '', `s${r}${k}`]);
      if (pts) votes.push([r, 'T', track, 'Artist', p, 'Voter', pts, '', `s${r}${k}`]);
    });
    Object.entries(totals).sort((a, b) => b[1] - a[1]).forEach(([p, t], k) => stand.push([r, 'T', p, t, k + 1, 0]));
  });
  const heads = (name) => read(`${name}.csv`).replace(/^\uFEFF/, '').split(/\r?\n/)[0].split(',');
  const csv = (name, rows) => [heads(name).join(','), ...rows.map((o) => heads(name).map((h) => o[h] ?? '').join(','))].join('\n');
  return modelFromTexts({
    rounds: csv('rounds', Array.from({ length: rounds }, (_, i) => ({ Round: i + 1, Theme: 'T', Status: i < played.length ? 'Completed' : 'In progress' }))),
    submissions: csv('submissions', sub.map(([Round, Theme, Rank, Track, Artist, Submitter, Points, before, dnv, , , id]) => ({
      Round, Theme, Rank, Track, Artist, Submitter, Points, 'Points before penalty': before, 'Submitter did not vote': dnv, 'Spotify link': `https://open.spotify.com/track/${id}`, 'Submission ID': id,
    }))),
    votes: csv('votes', votes.map(([Round, Theme, Track, Artist, Submitter, Voter, Points, , id]) => ({ Round, Theme, Track, Artist, Submitter, Voter, Points, 'Submission ID': id }))),
    standings: csv('standings', stand.map(([after, Theme, Player, total, Position]) => ({ 'After round': after, Theme, Player, 'Total points': total, Position }))),
  });
}

describe('all-time figures, on a made-up league', () => {
  // 2001: 10 points a round. 2002: 20 points a round, one round still to play.
  const at = buildAllTime([
    { season: '2002', model: season([[['Ann', 'One', 12], ['Bob', 'Two', 6], ['Cat', 'Three', 2], ['Dee', 'Four', 0]]], 2) },
    { season: '2001', model: season([[['Ann', 'One', 6], ['Bob', 'Five', 4]], [['Ann', 'Six', 7], ['Bob', 'Seven', 3, true]]]) },
  ]);

  it('measures songs by share of their round and against an even split', () => {
    const [first] = at.entries;
    expect([first.season, first.share, first.par]).toEqual(['2001', 0.6, 1.2]);
    const last = at.entries.find((e) => e.season === '2002' && e.submitter === 'Ann');
    expect([last.share, last.par]).toEqual([0.6, 2.4]);
    expect(bestSongs(at, 'share', 1)[0].track).toBe('Six');
    expect(bestSongs(at, 'par', 1)[0].season).toBe('2002');
    expect(bestOfEachSeason(at).map((e) => [e.season, e.track])).toEqual([['2002', 'One'], ['2001', 'Six']]);
  });

  it('only gives a title for a finished season', () => {
    expect(at.honours.map((h) => [h.season, h.complete, h.champions])).toEqual([['2001', true, ['Ann']], ['2002', false, []]]);
    expect(allTimeTable(at)[0]).toMatchObject({ player: 'Ann', seasons: 2, rounds: 3, titles: 1, wins: 3 });
    expect(allTimeTable(at).find((r) => r.player === 'Bob')).toMatchObject({ missedVotes: 1, rounds: 3 });
  });

  it('counts head-to-heads from both sides', () => {
    const h = headToHead(at);
    expect(h.get('Ann', 'Bob')).toMatchObject({ met: 3, above: 3, below: 0, rate: 1 });
    expect(h.get('Ann', 'Bob').seasons.map((s) => s.above)).toEqual([2, 1]);
    expect(h.get('Bob', 'Dee')).toMatchObject({ met: 1, above: 1 });
  });

  it('spots repeats, and runs that carry over the new year', () => {
    expect(repeatSongs(at).map((g) => [g.track, g.entries.length, g.loyal])).toEqual([['One', 2, 'Ann']]);
    expect(records(at).winning[0]).toMatchObject({ player: 'Ann', length: 3, from: { season: '2001' }, to: { season: '2002' } });
  });
});

describe('matching titles', () => {
  it('ignores accents, brackets, punctuation and "&"', () => {
    expect(matchKey('Running Up That Hill (A Deal With God)')).toBe('running up that hill');
    expect(matchKey('Booker T. & the M.G.’s')).toBe('booker t and the mgs');
    expect(matchKey('(((())))')).not.toBe('');
  });
});

describe('all-time figures, on the real seasons', () => {
  const editions = readSeasons(read('seasons.csv')).map(({ season: s, path }) => ({ season: s, model: loadRealModel(path) }));
  const at = buildAllTime(editions);

  it('has every song from every finished round', () => {
    const songs = editions.flatMap(({ model }) => model.submissions.filter((s) => model.standingsByRound.has(s.round)));
    expect(at.entries.length).toBe(songs.length);
    expect(allTimeTable(at).reduce((t, r) => t + r.rounds, 0)).toBe(songs.length);
  });

  it('never gives a round more than all of its points', () => {
    for (const r of at.rounds) expect(r.entries.reduce((t, e) => t + e.share, 0)).toBeLessThanOrEqual(1 + 1e-9);
  });

  it('has head-to-heads that mirror each other and add up', () => {
    const h = headToHead(at);
    for (const c of h.cells) {
      const back = h.get(c.rival, c.player);
      expect([c.above, c.level, c.below]).toEqual([back.below, back.level, back.above]);
      expect(c.above + c.level + c.below).toBe(c.met);
      expect(c.seasons.reduce((t, s) => t + s.above + s.level + s.below, 0)).toBe(c.met);
    }
  });
});
