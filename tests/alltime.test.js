import { describe, it, expect } from 'vitest';
import { loadRealModel, read } from './helpers.js';
import { modelFromTexts } from '../src/data/model.js';
import { readSeasons } from '../src/data/seasons.js';
import { computeAwards, deadHeats, deadHeatWins, heroesToZero, kissesOfDeath, zeroesToHero } from '../src/data/awards.js';
import {
  buildAllTime, playerNumbers, headToHead, bestSongs, bestOfEachPlayer, bestOfEachSeason, repeatSongs, turnarounds, records, matchKey, lifetimeAwards, lineUps, topArtists, wipeouts, closestRivalries, RIVAL_ROUNDS,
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

  it('measures songs by share of their round, whatever the points on offer', () => {
    const shares = at.entries.filter((e) => e.submitter === 'Ann').map((e) => [e.season, e.points, e.share]);
    expect(shares).toEqual([['2001', 6, 0.6], ['2001', 7, 0.7], ['2002', 12, 0.6]]);
  });

  it('only gives a title for a finished season, and sizes the gap against the leader', () => {
    expect(at.honours.map((h) => [h.season, h.complete, h.champions, h.gap])).toEqual([['2001', true, ['Ann'], 9], ['2002', false, [], 6]]);
    expect(at.honours[0].gapShare).toBeCloseTo(9 / 13);
    expect(at.honours[1].spread).toMatchObject({ min: 0, max: 1 });
  });

  it('counts plain numbers for all seasons or one', () => {
    expect(playerNumbers(at).map((r) => r.player)).toEqual(['Ann', 'Bob', 'Cat', 'Dee']);
    expect(playerNumbers(at)[1]).toMatchObject({ player: 'Bob', seasons: 2, rounds: 3, wins: 0, lasts: 2, missedVotes: 1, place: null });
    expect(playerNumbers(at, '2002')[0]).toMatchObject({ player: 'Ann', rounds: 1, wins: 1, winRate: 1, place: 1, points: 12 });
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

describe('songs that keep winning', () => {
  it('counts wins across seasons, and tells songs with the same title apart', () => {
    const editions = readSeasons(read('seasons.csv')).map(({ season: s, path }) => ({ season: s, model: loadRealModel(path) }));
    const won = repeatSongs(buildAllTime(editions)).filter((g) => g.wins > 1);
    expect(won.map((g) => [g.track, g.wins]).sort()).toEqual([
      ['American Pie', 2], ['Blue Monday', 2], ["C'est la Vie", 2], ['Nineteen Hundred And Eighty Five', 2], ['Richard III', 2], ['Ruby Tuesday', 2],
    ]);
  });
});

describe('comebacks', () => {
  const at = (...rounds) => buildAllTime([{ season: '2001', model: season(rounds) }]);
  const win = [['Ann', 'One', 5], ['Bob', 'Two', 3], ['Cat', 'Three', 1]];
  const swap = [['Ann', 'Three', 5], ['Bob', 'Four', 3], ['Cat', 'One', 1]];
  it('spots last-then-first and first-then-last, in that order only', () => {
    const { comebacks, falls } = turnarounds(at(win, swap));
    expect(comebacks.map((d) => [d.track, d.from.round, d.to.round])).toEqual([['Three', 1, 2]]);
    expect(falls.map((d) => [d.track, d.from.round, d.to.round])).toEqual([['One', 1, 2]]);
  });
  it('names the nearest miss when nothing has come all the way back', () => {
    const { comebacks, nearly } = turnarounds(at(win, [['Ann', 'Five', 5], ['Bob', 'Three', 3], ['Cat', 'Six', 1]]));
    expect(comebacks).toEqual([]);
    expect(nearly.map((d) => [d.track, d.to.rank])).toEqual([['Three', 2]]);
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
    expect(playerNumbers(at).reduce((t, r) => t + r.rounds, 0)).toBe(songs.length);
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

  it('lists one best song each, from rounds of a fair size', () => {
    const best = bestOfEachPlayer(at);
    expect(new Set(best.map((e) => e.submitter)).size).toBe(at.players.length);
    expect(best[0]).toEqual(bestSongs(at, 'share', 1)[0]);
    expect([...best, ...bestOfEachSeason(at)].every((e) => e.songs >= 5)).toBe(true);
    expect(bestOfEachSeason(at).map((e) => e.season)).toEqual([...at.seasons].reverse());
  });

  it('matches the season awards where they count the same thing', () => {
    const life = new Map(lifetimeAwards(at).map((a) => [a.key, a]));
    expect(life.size % 3).toBe(0); // fills the three-column grid
    const perSeason = (count) => {
      const t = {};
      for (const { model } of editions) for (const [p, n] of count(model)) t[p] = (t[p] || 0) + n;
      return Math.max(...Object.values(t));
    };
    expect(life.get('forgetful').podium[0].value).toBe(perSeason((m) => m.players.map((p) => [p, m.submissions.filter((s) => s.submitter === p && s.didNotVote).length])));
    expect(life.get('chattiest').podium[0].value).toBe(perSeason((m) => m.players.map((p) => [p, m.votes.filter((v) => v.voter === p && v.comment).length])));
    expect(life.get('pressure-cooker').podium[0].value).toBe(perSeason((m) => deadHeatWins(deadHeats(m)).map((d) => [d.player, d.wins])));
    expect(life.get('no-show').podium[0].value).toBe(perSeason((m) => computeAwards(m).find((a) => a.key === 'no-show').absences.rows.map((d) => [d.player, d.value])));
  });

  it('ranks songs by plain points too', () => {
    const top = bestSongs(at, 'points');
    expect(top[0].points).toBe(Math.max(...at.entries.map((e) => e.points)));
    expect(bestOfEachPlayer(at, 'points')).toHaveLength(at.players.length);
    for (const e of bestOfEachSeason(at, 'points')) expect(e.points).toBe(Math.max(...at.entries.filter((x) => x.season === e.season).map((x) => x.points)));
  });

  it('finds the closest rivalries among players who have met often enough', () => {
    const top = closestRivalries(at);
    const gap = (c) => Math.abs(c.above - c.below) / c.met;
    expect(top.length).toBeGreaterThanOrEqual(5);
    expect(top.every((c) => c.place <= 5)).toBe(true);
    expect(new Set(top.map((c) => [c.player, c.rival].sort().join('|'))).size).toBe(top.length);
    const widest = gap(top[top.length - 1]);
    for (const c of headToHead(at).cells) if (c.met >= RIVAL_ROUNDS && gap(c) < widest) expect(top.some((t) => t.met === c.met && gap(t) === gap(c))).toBe(true);
  });

  it('hands out spoons, falls and kisses that agree with the results', () => {
    const life = new Map(lifetimeAwards(at).map((a) => [a.key, a]));
    expect(life.get('wooden-spoon').podium[0].value).toBe(Math.max(...playerNumbers(at).map((r) => r.lasts)));
    for (const { model } of editions) {
      for (const f of heroesToZero(model)) {
        const rank = (r) => model.subsByRound.get(r).find((s) => s.submitter === f.player).rank;
        expect(rank(f.round)).toBe(1);
        expect(rank(f.next)).toBe(Math.max(...model.subsByRound.get(f.next).map((s) => s.rank)));
      }
      for (const f of zeroesToHero(model)) {
        const songs = (r) => model.subsByRound.get(r);
        expect(songs(f.next).find((s) => s.submitter === f.player).rank).toBe(1);
        expect(songs(f.round).find((s) => s.submitter === f.player).rank).toBe(Math.max(...songs(f.round).map((s) => s.rank)));
      }
      for (const k of kissesOfDeath(model)) expect(k.doomed).toBeLessThanOrEqual(k.rounds);
    }
  });

  it('marks every song named in wipeouts.csv, and only those', () => {
    const { rounds, players, illicit } = wipeouts(at);
    const named = editions.flatMap(({ season, model }) => [...model.wipeouts.players].map((k) => `${season}|${k}`)).sort();
    expect(rounds.flatMap((r) => r.out.map((e) => `${r.season}|${r.round}|${e.submitter}`)).sort()).toEqual(named);
    expect(players.reduce((t, d) => t + d.out, 0)).toBe(named.length);
    const points = rounds.flatMap((r) => r.out).reduce((t, e) => t + e.points, 0);
    expect(illicit.reduce((t, v) => t + v.points, 0)).toBe(points);
  });

  it('lists winless artists by number of entries', () => {
    const { winless } = topArtists(at);
    for (const a of winless.slice(0, 5)) expect(at.entries.some((e) => matchKey(e.artist) === matchKey(a.artist) && e.rank === 1)).toBe(false);
    expect(winless[0].count).toBeGreaterThanOrEqual(winless[1].count);
  });

  it('ranks artists by wins, then by fewest entries', () => {
    const { winners } = topArtists(at);
    expect(winners.length).toBeGreaterThanOrEqual(5);
    winners.forEach((a, i) => {
      expect(a.won).toHaveLength(a.wins);
      if (i) expect(winners[i - 1].wins > a.wins || (winners[i - 1].wins === a.wins && winners[i - 1].count <= a.count)).toBe(true);
    });
  });

  it('gives everyone an archetype for each season they played', () => {
    for (const d of lineUps(at)) expect(d.types.length).toBe(playerNumbers(at).find((r) => r.player === d.player).seasons);
  });
});

describe('pressure cooker', () => {
  it('goes to whoever has won the most dead heats, on the Photo Finish card', () => {
    const model = loadRealModel();
    const photo = computeAwards(model).find((a) => a.key === 'closest-round');
    const most = deadHeatWins(deadHeats(model));
    expect(photo.note.entries.map((e) => e.player)).toEqual(most.filter((d) => d.wins === most[0].wins).map((d) => d.player));
    for (const h of deadHeats(model)) expect(h.level).toEqual(expect.arrayContaining(h.winners));
  });
});

describe('front pages', () => {
  it('has a headline for every season, and drops one tied to an earlier round', () => {
    for (const { path } of readSeasons(read('seasons.csv')).slice(1)) expect(loadRealModel(path).frontPage?.headline).toBeTruthy();
    const texts = Object.fromEntries(['rounds', 'submissions', 'votes', 'standings'].map((f) => [f, read(`${f}.csv`)]));
    const last = modelFromTexts(texts).lastScoredRound;
    const page = (after) => modelFromTexts({ ...texts, season: `Setting,Value\nHeadline,Extra\nHeadline after round,${after}\n` }).frontPage;
    expect(page(last)).toMatchObject({ headline: 'Extra' });
    expect(page(last - 1)).toBeNull();
  });
});
