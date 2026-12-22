// All-time figures across every season. Pure functions over the per-season models.
//
// Raw points can't be compared between seasons: voters have had 10, 15 or 20 points to give, and
// the number of voters changes from round to round. So a song is measured by its share of the
// points given out in its round. Rounds with only three or four songs give everyone a big share,
// so the best-song lists leave them out.
import { mean, quantileSorted } from 'd3-array';
import { award, deadHeats, deadHeatWins, heroesToZero, kissesOfDeath, podiumAward, songRef, times, winners, zeroesToHero } from './awards.js';
import { archetypes } from './archetypes.js';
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
        ...s, season, songs: songs.length, share: s.points / given, shareLost: (s.pointsBeforePenalty - s.points) / given,
        comments: (model.votesBySub.get(s.id) || []).filter((v) => v.comment).length,
      }));
      const lowest = Math.max(...list.map((e) => e.rank));
      for (const e of list) e.last = e.rank === lowest && list.length > 1;
      rounds.push({ season, round, theme: songs[0].theme, entries: list, notYetJoined: model.players.filter((p) => !model.hadJoined(round, p)) });
      entries.push(...list);
    }
  }

  const players = [...new Set(seasons.flatMap(({ model }) => model.players))].sort(byName);
  const newestFirst = [...seasons].reverse();
  const meta = (p) => newestFirst.map(({ model }) => model.playerMeta.get(p)).find(Boolean);
  const playerMeta = new Map(players.filter(meta).map((p) => [p, meta(p)]));

  return {
    editions: seasons,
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
      gapShare: s.leaders[0]?.total ? s.gap / s.leaders[0].total : 0, // of the leader's total
      spread: spread(s.table.map((r) => r.total)),
    };
  });
}

/** Box-plot figures as fractions of the leader's total: whiskers reach the lowest and highest player. */
function spread(totals) {
  const best = Math.max(0, ...totals);
  if (!best) return null;
  const v = totals.map((t) => t / best).sort((a, b) => a - b);
  return { min: v[0], q1: quantileSorted(v, 0.25), median: quantileSorted(v, 0.5), q3: quantileSorted(v, 0.75), max: v[v.length - 1] };
}

/** Everyone's plain numbers, in alphabetical order, for one season or (with none given) all of them. */
export function playerNumbers(at, season = null) {
  const h = at.honours.find((x) => x.season === season);
  return at.players.map((player) => {
    const own = at.entries.filter((e) => e.submitter === player && (!season || e.season === season));
    const row = h?.table.find((r) => r.player === player);
    return {
      player,
      seasons: new Set(own.map((e) => e.season)).size,
      rounds: own.length,
      wins: own.filter((e) => e.rank === 1).length,
      winRate: own.length ? own.filter((e) => e.rank === 1).length / own.length : 0,
      podiums: own.filter((e) => e.rank <= 3).length,
      averageFinish: mean(own, (e) => e.rank) ?? null,
      lasts: own.filter((e) => e.last).length,
      missedVotes: own.filter((e) => e.didNotVote).length,
      place: row?.place ?? null,
      points: row?.total ?? null,
    };
  }).filter((r) => r.rounds).sort((a, b) => byName(at.displayName(a.player), at.displayName(b.player)));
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

/** Pairs need this many rounds together before they count as rivals. */
export const RIVAL_ROUNDS = 25;
/**
 * The closest head-to-heads: smallest gap in finishes above each other, as a share of rounds together.
 * Pairs level with the last place are all included.
 */
export function closestRivalries(at, limit = 5) {
  const gap = (c) => Math.abs(c.above - c.below) / c.met;
  const pairs = headToHead(at).cells.filter((c) => c.met >= RIVAL_ROUNDS && (c.above > c.below || (c.above === c.below && c.player < c.rival)))
    .sort((a, b) => gap(a) - gap(b) || b.met - a.met);
  return pairs.map((c) => ({ ...c, place: 1 + pairs.filter((o) => gap(o) < gap(c)).length })).filter((c) => c.place <= limit);
}

/** Rounds smaller than this are left out of the best-song lists when ranking by share. */
export const MIN_SONGS = 5;
const ORDER = {
  share: (a, b) => b.share - a.share || b.songs - a.songs,
  points: (a, b) => b.points - a.points || b.share - a.share,
};
const ranked = (at, by) => at.entries.filter((e) => by === 'points' || e.songs >= MIN_SONGS).sort(ORDER[by]);
const firstOfEach = (list, key, by) => [...new Map(list.map((e) => [e[key], e]).reverse()).values()].sort(ORDER[by]);

/** Best songs, by 'share' of their round's points or by the 'points' themselves. */
export const bestSongs = (at, by = 'share', limit = 10) => ranked(at, by).slice(0, limit);
/** Each player's best song, best first. */
export const bestOfEachPlayer = (at, by = 'share') => firstOfEach(ranked(at, by), 'submitter', by);
/** The best song of each season, newest season first. */
export const bestOfEachSeason = (at, by = 'share') => firstOfEach(ranked(at, by), 'season', by).sort((a, b) => at.seasons.indexOf(b.season) - at.seasons.indexOf(a.season));

/** Songs entered more than once, most often first. Different versions of a song count together. */
export function repeatSongs(at) {
  const groups = new Map();
  for (const e of at.entries) groups.set(songKey(e), [...(groups.get(songKey(e)) || []), e]);
  return [...groups.values()].filter((g) => g.length > 1)
    .map((g) => ({
      track: cleanTitle(g[0].track).replace(/\s*[([][^)\]]*remaster[^)\]]*[)\]]/gi, ''), artist: g[0].artist, spotifyLink: g[0].spotifyLink, entries: g,
      wins: g.filter((e) => e.rank === 1).length,
      loyal: new Set(g.map((e) => e.submitter)).size === 1 ? g[0].submitter : null,
    }))
    .sort((a, b) => b.entries.length - a.entries.length || sum(b.entries, (e) => e.share) - sum(a.entries, (e) => e.share));
}

/**
 * Repeat songs whose luck turned: `comebacks` finished last and then won on a later entry, `falls` won and
 * then finished last. Each is { ...song, from, to }. `nearly` is the best later finish by a song that had
 * been last, for when nothing has gone all the way.
 */
export function turnarounds(at) {
  const songs = repeatSongs(at);
  const turn = (before, after) => songs.flatMap((g) => {
    const i = g.entries.findIndex(before);
    const to = i < 0 ? null : g.entries.slice(i + 1).find(after);
    return to ? [{ ...g, from: g.entries.slice(0, g.entries.indexOf(to)).filter(before).pop(), to }] : [];
  });
  const isLast = (e) => e.last;
  const won = (e) => e.rank === 1;
  const later = songs.flatMap((g) => {
    const i = g.entries.findIndex(isLast);
    return i < 0 ? [] : g.entries.slice(i + 1).filter((e) => !e.last).map((to) => ({ ...g, from: g.entries[i], to }));
  });
  const best = Math.min(...later.map((d) => d.to.rank));
  return { comebacks: turn(isLast, won), falls: turn(won, isLast), nearly: later.filter((d) => d.to.rank === best) };
}

/** Artists entered most often, with ties at the cut-off counted rather than listed. */
export function topArtists(at, limit = 10) {
  const groups = new Map();
  for (const e of at.entries) groups.set(matchKey(e.artist), [...(groups.get(matchKey(e.artist)) || []), e]);
  const all = [...groups.values()].map((g) => {
    const by = new Map();
    for (const e of g) by.set(e.submitter, (by.get(e.submitter) || 0) + 1);
    return { artist: g[0].artist, count: g.length, wins: g.filter((e) => e.rank === 1).length, won: g.filter((e) => e.rank === 1), best: [...g].sort((a, b) => a.rank - b.rank || b.share - a.share)[0], fans: [...by].sort((a, b) => b[1] - a[1] || byName(a[0], b[0])) };
  }).sort((a, b) => b.count - a.count || b.wins - a.wins || byName(a.artist, b.artist));
  const top = all.slice(0, limit);
  const winless = all.filter((a) => !a.wins);
  // Most wins, then the fewest entries needed to get them. Artists level on both share a place.
  const ahead = (a, b) => b.wins - a.wins || a.count - b.count;
  const placed = all.filter((a) => a.wins).map((a, _, list) => ({ ...a, place: 1 + list.filter((o) => ahead(o, a) < 0).length }))
    .sort((a, b) => ahead(a, b) || byName(a.artist, b.artist));
  const winners = placed.filter((a) => a.place <= 5);
  const winnersTied = placed.filter((a) => a.place > 5 && a.wins === winners[winners.length - 1].wins).length;
  return { total: all.length, top, winless, winners, winnersTied, alsoTied: all.slice(limit).filter((a) => a.count === top[top.length - 1]?.count).length };
}

/** Every wipeout round, newest first, with the songs that were wiped out, and how often it's happened to each player. */
export function wipeouts(at) {
  const rounds = at.rounds.filter((r) => at.editions.find((e) => e.season === r.season).model.wipeouts.rounds.includes(r.round))
    .map((r) => ({ season: r.season, round: r.round, theme: r.theme, songs: r.entries.length, out: r.entries.filter((e) => e.wipedOut), played: r.entries.map((e) => e.submitter) }))
    .reverse();
  const players = at.players.map((player) => ({
    player, played: rounds.filter((r) => r.played.includes(player)).length, out: rounds.filter((r) => r.out.some((e) => e.submitter === player)).length,
  })).filter((d) => d.played);
  // Votes with points in them that went to a song that had been wiped out.
  const illicit = rounds.flatMap((r) => {
    const { model } = at.editions.find((e) => e.season === r.season);
    const out = new Set(r.out.map((e) => e.submitter));
    return model.votes.filter((v) => v.round === r.round && out.has(v.submitter) && v.points > 0)
      .map((v) => ({ season: r.season, round: r.round, voter: v.voter, player: v.submitter, points: v.points }));
  });
  return { rounds, players, illicit };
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

  return { winning: runs(at, (e) => e.rank === 1), waits };
}

/** The archetype each player got in each season they played: [{ player, types: [{ season, ...archetype }] }]. */
export function lineUps(at) {
  const bySeason = at.editions.map(({ season, model }) => ({ season, types: archetypes(model) }));
  return at.players.map((player) => ({
    player,
    types: bySeason.filter((s) => s.types.has(player)).map((s) => ({ season: s.season, ...s.types.get(player) })),
  })).filter((d) => d.types.length).sort((a, b) => byName(at.displayName(a.player), at.displayName(b.player)));
}

/** Submissions and language tags from every season, for the title statistics in trivia.js and scrabble.js. */
export function mergedTitles(at) {
  const tags = new Map(at.editions.flatMap(({ model }) => model.languages).map((l) => [`${l.language}|${l.track}|${l.artist}`, l]));
  return { submissions: at.entries, languages: [...tags.values()] };
}

/** The Lansburys, over every season. Same shape as computeAwards(), so the same cards can draw them. */
export function lifetimeAwards(at) {
  const n = (x, unit) => `${x.toLocaleString('en-GB')} ${unit}${x === 1 ? '' : 's'}`;
  const pct = (x) => `${Math.round(x * 100)}%`;
  const people = new Map(at.players.map((player) => [player, {
    player, ballots: 0, allIn: 0, topShare: 0, songsSeen: 0, songsPointed: 0, comments: 0, open: 0, entered: 0, missedVotes: 0,
    seconds: 0, late: null, lasts: 0, wins: 0, falls: 0, rises: 0, doomed: 0,
  }]));
  const topPicks = new Map(); // `${voter}|${submitter}` -> rounds in which it was the voter's (joint) top song

  for (const { season, model } of at.editions) {
    for (const r of model.scoredRounds) {
      const songs = model.subsByRound.get(r) || [];
      const ballots = new Map();
      for (const v of model.votesByRound.get(r) || []) {
        if (v.comment) people.get(v.voter).comments += 1;
        if (v.points > 0) ballots.set(v.voter, [...(ballots.get(v.voter) || []), v]);
      }
      for (const [voter, votes] of ballots) {
        const d = people.get(voter);
        const best = Math.max(...votes.map((v) => v.points));
        d.ballots += 1;
        d.allIn += votes.length === 1 ? 1 : 0;
        d.topShare += best / sum(votes, (v) => v.points);
        d.songsSeen += songs.filter((s) => s.submitter !== voter).length;
        d.songsPointed += votes.length;
        for (const v of votes) {
          if (v.points === best) topPicks.set(`${voter}|${v.submitter}`, (topPicks.get(`${voter}|${v.submitter}`) || 0) + 1);
        }
      }
      for (const player of model.players) {
        const d = people.get(player);
        if (!model.hadJoined(r, player)) { d.late = { season, round: r }; continue; }
        d.open += 1;
        const s = songs.find((x) => x.submitter === player);
        if (!s) continue;
        d.entered += 1;
        d.missedVotes += s.didNotVote ? 1 : 0;
        d.seconds += s.rank === 2 ? 1 : 0;
      }
    }
  }
  for (const { model } of at.editions) {
    for (const f of heroesToZero(model)) people.get(f.player).falls += 1;
    for (const f of zeroesToHero(model)) people.get(f.player).rises += 1;
    for (const k of kissesOfDeath(model)) people.get(k.player).doomed += k.doomed;
  }
  for (const e of at.entries) {
    people.get(e.submitter).lasts += e.last ? 1 : 0;
    people.get(e.submitter).wins += e.rank === 1 ? 1 : 0;
  }
  const all = [...people.values()];
  const voters = all.filter((d) => d.ballots >= 20);
  const player = (figure, detail) => (d, v) => ({ player: d.player, figure: figure(v, d), detail: detail?.(d) });
  const top = (key, title, definition, list, value, entry) => podiumAward(key, title, definition, list, value, entry, { minValue: 0 });

  const heats = at.editions.flatMap(({ season, model }) => deadHeats(model).map((h) => ({ ...h, round: `${season} R${h.round}` })));
  const pairs = at.players.flatMap((a, i) => at.players.slice(i + 1).map((b) => {
    const [ab, ba] = [topPicks.get(`${a}|${b}`) || 0, topPicks.get(`${b}|${a}`) || 0];
    return { players: [a, b], ab, ba, total: ab + ba };
  }));
  const bestPair = Math.max(0, ...pairs.map((p) => p.total));

  const risen = winners(all.filter((d) => d.rises), (d) => d.rises);
  const talked = winners(at.entries.map((e) => ({ e, comments: e.comments })), (d) => d.comments, { tiebreak: (a, b) => b.e.share - a.e.share });

  const out = [
    award('most-discussed', 'Most Talked About', 'Songs with the most comments from other players.', talked.top, ({ e }) => ({
      song: songRef(e), player: e.submitter, figure: n(talked.value, 'comment'), detail: n(e.points, 'point'),
    })),
    top('biggest-vote', 'All Eggs in One Basket', 'Most rounds spent putting every point on a single song.', all, (d) => d.allIn, player((v) => (v === 1 ? 'once' : `${v} times`))),
    top('spreader', 'The Philanthropist', 'Gives points to the most of what’s on offer.', voters, (d) => d.songsPointed / d.songsSeen, player((v) => `${pct(v)} of songs`)),
    top('piler', 'Picks a Favourite', 'Gives the biggest share of their points to their top song, on average.', voters, (d) => d.topShare / d.ballots, player((v) => `${pct(v)} of points`)),
    top('chattiest', 'Letters to the Editor', 'Most comments on other people’s songs.', all, (d) => d.comments, player((v) => n(v, 'comment'))),
    top('pressure-cooker', 'Pressure Cooker', 'Most dead heats won, when songs finish level and it goes to a tiebreak.', deadHeatWins(heats), (d) => d.wins, player((v) => n(v, 'dead heat'))),
    top('wooden-spoon', 'The Wooden Spoon', 'Most last places in a round, joint ones included.', all, (d) => d.lasts, player((v) => n(v, 'last place'))),
    {
      ...top('hero-to-zero', 'Hero to Zero', 'How many of their wins were followed by last place in the very next round. Players with at least ten wins.', all.filter((d) => d.wins >= 10), (d) => d.falls / d.wins, player((v, d) => `${d.falls} of ${n(d.wins, 'win')}`)),
      ...(risen.top.length ? {
        note: {
          key: 'zero-to-hero', title: 'Zero to Hero', definition: 'Came last in a round, then won the very next one, most often.',
          entries: risen.top.map((d) => ({ player: d.player, figure: times(d.rises), detail: `from ${n(d.lasts, 'last place')}` })),
        },
      } : {}),
    },
    top('kiss-of-death', 'Kiss of Death', 'Whose favourite song of the round most often finishes in the bottom half.', voters, (d) => d.doomed / d.ballots, player((v) => `${pct(v)} doomed`)),
    top('distant-second', 'The Distant Second', 'Most runner-up finishes. So close, so often.', all, (d) => d.seconds, player((v) => n(v, 'second place'))),
    {
      key: 'mutual', title: 'Mutual Appreciation Society', definition: 'The two players who have made each other’s song their top pick most often.',
      entries: pairs.filter((p) => bestPair && p.total === bestPair).map((p) => ({
        players: p.players, figure: n(p.total, 'top pick'),
        detail: `${at.displayName(p.players[0])} → ${at.displayName(p.players[1])}: ${p.ab} · ${at.displayName(p.players[1])} → ${at.displayName(p.players[0])}: ${p.ba}. Joint top picks count.`,
      })),
      extra: [], more: 0,
    },
    podiumAward('wipeout', 'Vanishing Points', 'Largest share of a round’s points lost to a missed vote.', at.entries, (e) => e.shareLost, (e, v) => ({
      song: songRef(e), player: e.submitter, figure: `${pct(v)} lost`,
    }), { minValue: 0 }),
    top('forgetful', 'Dog Ate My Ballot', 'Most songs scoring zero because their owner didn’t vote.', all, (d) => d.missedVotes, player((v) => n(v, 'ballot'))),
    top('no-show', 'Dog Ate My Entire Music League App', 'Most rounds without a song, in seasons they played. Rounds before they joined don’t count.', all, (d) => d.open - d.entered, player((v) => n(v, 'week'))),
  ];
  const perfect = all.filter((d) => d.open > 0 && d.entered === d.open)
    .sort((a, b) => b.open - a.open || byName(a.player, b.player));
  if (perfect.length) {
    out.push({
      key: 'ever-present', title: 'Dog Ate Nothing O’ Mine', definition: 'A song in every single round of every season they’ve played.',
      attendance: {
        total: Math.max(...perfect.map((d) => d.open)),
        note: 'A shaded centre means they never missed a vote either.',
        rows: perfect.map((d) => ({
          player: d.player, rounds: d.open, votedEvery: d.missedVotes === 0,
          note: (d.late ? `Joined after ${d.late.season} round ${d.late.round}. ` : '') + (d.missedVotes ? `Missed ${n(d.missedVotes, 'vote')}` : 'Voted every round too'),
        })),
      },
      entries: [], extra: [], more: 0,
    });
  }
  return out.filter((a) => a.attendance || a.entries.length);
}
