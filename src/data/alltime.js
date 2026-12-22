// All-time figures across every season. Pure functions over the per-season models.
//
// Raw points can't be compared between seasons: voters have had 10, 15 or 20 points to give, and
// the number of voters changes from round to round. So a song is measured by its share of the
// points given out in its round. Shares still run higher when fewer songs are in, so each one also
// has a "par" figure: the share divided by an even split of that round (1 = exactly an even split).
import { summary } from './stats.js';
import { cleanTitle } from './trivia.js';

const sum = (arr, f = (d) => d) => arr.reduce((t, d) => t + f(d), 0);
const byName = (a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' });

/** Lower case, no accents, brackets or punctuation: enough to spot the same song or artist twice. */
export function matchKey(text) {
  const plain = String(text).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const tidy = (s) => s.replace(/&/g, ' and ').replace(/['’‘]/g, '').replace(/\.(?=\S)|\.$/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  return tidy(plain.replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')) || tidy(plain) || plain.trim();
}
const songKey = (s) => `${matchKey(cleanTitle(s.track))}|${matchKey(s.artist)}`;

/**
 * @param {{season:string, model:object}[]} editions one per season, in any order
 */
export function buildAllTime(editions) {
  const seasons = [...editions].sort((a, b) => a.season.localeCompare(b.season, 'en', { numeric: true }));

  // Every song in every finished round, oldest first.
  const entries = [];
  const rounds = [];
  for (const { season, model } of seasons) {
    for (const round of model.scoredRounds) {
      const given = sum(model.votesByRound.get(round) || [], (v) => v.points);
      const songs = model.subsByRound.get(round) || [];
      if (!given || !songs.length) continue;
      const list = songs.map((s) => ({
        ...s, season, songs: songs.length, share: s.points / given, par: (s.points / given) * songs.length,
      }));
      rounds.push({ season, round, theme: songs[0].theme, entries: list, notYetJoined: model.players.filter((p) => !model.hadJoined(round, p)) });
      entries.push(...list);
    }
  }

  const players = [...new Set(seasons.flatMap(({ model }) => model.players))].sort(byName);
  const newestFirst = [...seasons].reverse();
  const meta = (p) => newestFirst.map(({ model }) => model.playerMeta.get(p)).find(Boolean);
  const playerMeta = new Map(players.filter(meta).map((p) => [p, meta(p)]));

  return {
    seasons: seasons.map(({ season }) => season),
    honours: honours(seasons),
    rounds,
    entries,
    // Enough of a season model for playerTag() and the colours to work.
    players,
    playerMeta,
    displayName: (p) => playerMeta.get(p)?.displayName || p,
  };
}

/** Final table of each season. A season with rounds still to play has a leader and no champion. */
function honours(seasons) {
  return seasons.map(({ season, model }) => {
    const s = summary(model);
    const complete = s.lastScoredRound > 0 && s.remainingRounds === 0;
    return {
      season,
      complete,
      played: model.scoredRounds.length,
      totalRounds: s.totalRounds,
      table: s.table.map((r) => ({ player: r.player, total: r.total, place: 1 + s.table.filter((o) => o.total > r.total).length })),
      champions: complete ? s.leaders.map((r) => r.player) : [],
      leaders: s.leaders.map((r) => r.player),
      gap: s.gap,
      gapShare: s.pointsAwarded ? s.gap / s.pointsAwarded : 0,
    };
  });
}

/** One row per player, best first by how they do against an even split of the points. */
export function allTimeTable(at) {
  return at.players.map((player) => {
    const own = at.entries.filter((e) => e.submitter === player);
    return {
      player,
      seasons: new Set(own.map((e) => e.season)).size,
      rounds: own.length,
      titles: at.honours.filter((h) => h.champions.includes(player)).length,
      wins: own.filter((e) => e.rank === 1).length,
      podiums: own.filter((e) => e.rank <= 3).length,
      missedVotes: own.filter((e) => e.didNotVote).length,
      share: own.length ? sum(own, (e) => e.share) / own.length : 0,
      par: own.length ? sum(own, (e) => e.par) / own.length : 0,
    };
  }).filter((r) => r.rounds).sort((a, b) => b.par - a.par || b.wins - a.wins || byName(a.player, b.player));
}

/**
 * Head to head: in the rounds where both players had a song in, who finished higher?
 * get(a, b) is from a's side: { met, above, level, below, rate, seasons: [{ season, above, level, below }] }.
 */
export function headToHead(at) {
  const cells = new Map();
  for (const { season, entries } of at.rounds) {
    for (const a of entries) {
      for (const b of entries) {
        if (a.submitter === b.submitter) continue;
        const key = `${a.submitter}|${b.submitter}`;
        if (!cells.has(key)) cells.set(key, { player: a.submitter, rival: b.submitter, met: 0, above: 0, level: 0, below: 0, seasons: [] });
        const c = cells.get(key);
        let s = c.seasons[c.seasons.length - 1];
        if (s?.season !== season) c.seasons.push(s = { season, above: 0, level: 0, below: 0 });
        const how = a.rank < b.rank ? 'above' : a.rank > b.rank ? 'below' : 'level';
        c.met += 1;
        c[how] += 1;
        s[how] += 1;
      }
    }
  }
  for (const c of cells.values()) c.rate = c.above / c.met;
  return { cells: [...cells.values()], get: (a, b) => cells.get(`${a}|${b}`) || null };
}

/** Best songs, by share of their round's points or by how far they beat an even split. */
export function bestSongs(at, by = 'share', limit = 10) {
  const other = by === 'share' ? 'par' : 'share';
  return [...at.entries].sort((a, b) => b[by] - a[by] || b[other] - a[other]).slice(0, limit);
}

/** The best song of each season, by share, newest season first. */
export function bestOfEachSeason(at) {
  return [...at.seasons].reverse()
    .map((season) => bestSongs({ entries: at.entries.filter((e) => e.season === season) }, 'share', 1)[0])
    .filter(Boolean);
}

/** Songs entered more than once, most often first. Different versions of a song count together. */
export function repeatSongs(at) {
  const groups = new Map();
  for (const e of at.entries) groups.set(songKey(e), [...(groups.get(songKey(e)) || []), e]);
  return [...groups.values()].filter((g) => g.length > 1)
    .map((g) => ({
      track: cleanTitle(g[0].track).replace(/\s*[([][^)\]]*remaster[^)\]]*[)\]]/gi, ''), artist: g[0].artist, spotifyLink: g[0].spotifyLink, entries: g,
      loyal: new Set(g.map((e) => e.submitter)).size === 1 ? g[0].submitter : null,
    }))
    .sort((a, b) => b.entries.length - a.entries.length || sum(b.entries, (e) => e.par) - sum(a.entries, (e) => e.par));
}

/** Artists entered most often, with ties at the cut-off counted rather than listed. */
export function topArtists(at, limit = 10) {
  const groups = new Map();
  for (const e of at.entries) groups.set(matchKey(e.artist), [...(groups.get(matchKey(e.artist)) || []), e]);
  const all = [...groups.values()].map((g) => {
    const by = new Map();
    for (const e of g) by.set(e.submitter, (by.get(e.submitter) || 0) + 1);
    return { artist: g[0].artist, count: g.length, wins: g.filter((e) => e.rank === 1).length, fans: [...by].sort((a, b) => b[1] - a[1] || byName(a[0], b[0])) };
  }).sort((a, b) => b.count - a.count || b.wins - a.wins || byName(a.artist, b.artist));
  const top = all.slice(0, limit);
  return { total: all.length, top, alsoTied: all.slice(limit).filter((a) => a.count === top[top.length - 1]?.count).length };
}

/** Longest unbroken run of league rounds where test(entry) holds, per player, best first. A round they sat out ends the run. */
function runs(at, test) {
  const live = new Map();
  const best = new Map();
  for (const r of at.rounds) {
    const hit = new Set(r.entries.filter(test).map((e) => e.submitter));
    for (const p of [...live.keys()]) if (!hit.has(p)) live.delete(p);
    for (const p of hit) {
      const run = live.get(p) || { player: p, length: 0, from: { season: r.season, round: r.round } };
      run.length += 1;
      run.to = { season: r.season, round: r.round };
      live.set(p, run);
      if (run.length > (best.get(p)?.length || 0)) best.set(p, { ...run });
    }
  }
  return [...best.values()].sort((a, b) => b.length - a.length || byName(a.player, b.player));
}

/** The record book. Seasons run on from one another, so a run can carry over the new year. */
export function records(at) {
  const margins = at.rounds.filter((r) => r.entries.length > 1)
    .map((r) => ({ season: r.season, round: r.round, theme: r.theme, first: r.entries[0], second: r.entries[1], margin: r.entries[0].share - r.entries[1].share }))
    .sort((a, b) => b.margin - a.margin);

  const waits = [];
  for (const player of at.players) {
    const wins = at.rounds.map((r, i) => ({ i, season: r.season, round: r.round, won: r.entries.some((e) => e.submitter === player && e.rank === 1) })).filter((w) => w.won);
    let best = null;
    for (let k = 1; k < wins.length; k += 1) {
      const gap = wins[k].i - wins[k - 1].i;
      if (!best || gap > best.gap) best = { player, gap, from: wins[k - 1], to: wins[k] };
    }
    if (best) waits.push(best);
  }
  waits.sort((a, b) => b.gap - a.gap || byName(a.player, b.player));

  const seasonWins = at.honours.flatMap((h) => at.players.map((player) => {
    const wins = at.entries.filter((e) => e.season === h.season && e.submitter === player && e.rank === 1).length;
    return { player, season: h.season, wins, rounds: h.played, rate: h.played ? wins / h.played : 0 };
  })).filter((d) => d.wins).sort((a, b) => b.rate - a.rate || b.wins - a.wins);

  return {
    seasonWins,
    winning: runs(at, (e) => e.rank === 1),
    podium: runs(at, (e) => e.rank <= 3),
    margins,
    waits,
    titleRaces: at.honours.filter((h) => h.complete && h.champions.length === 1).sort((a, b) => a.gapShare - b.gapShare),
    missed: allTimeTable(at).filter((r) => r.missedVotes).sort((a, b) => b.missedVotes - a.missedVotes || byName(a.player, b.player)),
    everPresent: at.players.map((player) => ({
      player,
      rounds: at.entries.filter((e) => e.submitter === player && !e.didNotVote).length,
      before: at.rounds.filter((r) => r.notYetJoined.includes(player)).length,
      joinedAfter: at.rounds.filter((r) => r.notYetJoined.includes(player)).at(-1) || null,
    }))
      .sort((a, b) => b.rounds - a.rounds || byName(a.player, b.player)),
  };
}
