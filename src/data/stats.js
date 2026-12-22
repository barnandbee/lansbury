// Derived statistics. Pure functions over the model from model.js.
import { mean, deviation, median } from 'd3-array';

const sum = (arr, f = (d) => d) => arr.reduce((t, d) => t + f(d), 0);
const byName = (a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' });

/* ------------------------------------------------------------------ summary */

export function summary(model) {
  const last = model.lastScoredRound;
  const table = [...(model.standingsByRound.get(last)?.values() || [])]
    .sort((a, b) => a.position - b.position || b.total - a.total || byName(a.player, b.player));
  const leaders = table.filter((r) => r.total === table[0]?.total);
  const chasers = table.filter((r) => r.total < (table[0]?.total ?? 0));
  const second = chasers[0];
  const scoredVotes = model.votes.filter((v) => v.points > 0);
  const comments = model.votes.filter((v) => v.comment).length;
  const ownComments = model.submissions.filter((s) => s.comment).length;
  const remaining = model.rounds.filter((r) => r.round > last);
  return {
    lastScoredRound: last,
    totalRounds: model.totalRounds,
    remainingRounds: remaining.length,
    inProgress: model.rounds.filter((r) => !r.completed),
    table,
    leaders,
    gap: second ? table[0].total - second.total : 0,
    second,
    songs: model.submissions.length,
    votes: scoredVotes.length,
    pointsAwarded: sum(scoredVotes, (v) => v.points),
    comments,
    ownComments,
    artists: new Set(model.submissions.map((s) => s.artist.toLowerCase())).size,
    players: model.players.length,
  };
}

/* --------------------------------------------------------------------- race */

/**
 * One series per player across scored rounds.
 * Each point: { round, total, position, roundPoints, submitted, didNotVote, gap } where gap = leader total − total.
 */
export function raceSeries(model) {
  const leaderTotal = new Map();
  for (const r of model.scoredRounds) {
    const rows = [...model.standingsByRound.get(r).values()];
    leaderTotal.set(r, Math.max(...rows.map((d) => d.total)));
  }
  return model.players.map((player) => ({
    player,
    values: model.scoredRounds
      .map((r) => {
        const row = model.standingsByRound.get(r).get(player);
        if (!row) return null;
        return {
          round: r,
          total: row.total,
          position: row.position,
          roundPoints: row.roundPoints,
          submitted: row.submitted,
          didNotVote: row.didNotVote,
          gap: leaderTotal.get(r) - row.total,
        };
      })
      .filter(Boolean),
  }));
}

/* ------------------------------------------------------------------- rounds */

export function roundDetail(model, roundNumber) {
  const round = model.roundByNumber.get(roundNumber);
  if (!round) return null;
  const songs = (model.subsByRound.get(roundNumber) || []).map((s) => {
    const votes = model.votesBySub.get(s.id) || [];
    return {
      ...s,
      votes: votes.filter((v) => v.points > 0),
      commentOnly: votes.filter((v) => v.points === 0 && v.comment),
      commentCount: votes.filter((v) => v.comment).length,
      penalty: s.didNotVote ? s.pointsBeforePenalty - s.points : 0,
    };
  });
  const sorted = [...songs].sort((a, b) => b.points - a.points);
  const margin = sorted.length >= 2 ? sorted[0].points - sorted[1].points : null;
  const penalties = songs.filter((s) => s.didNotVote);
  const absent = model.standingsByRound.get(roundNumber)
    ? [...model.standingsByRound.get(roundNumber).values()].filter((r) => !r.submitted).map((r) => r.player)
    : [];
  const hadJoined = (p) => model.hadJoined(roundNumber, p);
  return {
    ...round,
    songs,
    margin,
    penalties,
    absent: absent.filter(hadJoined),
    notYetJoined: absent.filter((p) => !hadJoined(p)),
    notes: model.notes.get(roundNumber) || [],
    commentary: model.commentary.get(roundNumber) || null,
    hasData: songs.length > 0,
  };
}

/* --------------------------------------------------------- who votes for whom */

/**
 * Voter × submitter matrix.
 * sharedRounds = rounds where the voter voted (gave out points) and the submitter submitted a song,
 * i.e. the voter had the chance to give that player points.
 */
export function voteMatrix(model) {
  const players = model.players;
  const cells = new Map();
  const key = (v, s) => `${v}|${s}`;
  for (const v of players) {
    for (const s of players) {
      if (v === s) continue;
      cells.set(key(v, s), { voter: v, submitter: s, points: 0, sharedRounds: 0, votes: [], songsPointed: 0 });
    }
  }
  for (const vote of model.votes) {
    const c = cells.get(key(vote.voter, vote.submitter));
    if (!c) continue;
    c.points += vote.points;
    if (vote.points > 0) c.songsPointed += 1;
    c.votes.push(vote);
  }
  for (const r of model.rounds) {
    const voters = model.voted.get(r.round);
    const subs = model.submittedIn.get(r.round);
    if (!voters || !subs) continue;
    for (const v of voters) for (const s of subs) {
      const c = cells.get(key(v, s));
      if (c) c.sharedRounds += 1;
    }
  }
  for (const c of cells.values()) {
    c.perRound = c.sharedRounds ? c.points / c.sharedRounds : 0;
    c.votes.sort((a, b) => a.round - b.round);
  }
  const get = (v, s) => cells.get(key(v, s)) || null;
  const maxPoints = Math.max(0, ...[...cells.values()].map((c) => c.points));
  const maxPerRound = Math.max(0, ...[...cells.values()].map((c) => c.perRound));
  return { players, get, cells: [...cells.values()], maxPoints, maxPerRound };
}

/* ------------------------------------------------------------------ players */

function votingStyle(model, player) {
  const rounds = new Map();
  for (const v of model.votes) {
    if (v.voter !== player || v.points <= 0) continue;
    if (!rounds.has(v.round)) rounds.set(v.round, []);
    rounds.get(v.round).push(v.points);
  }
  const ballots = [...rounds.values()].map((pts) => pts.sort((a, b) => b - a));
  if (!ballots.length) return null;
  const songsPerRound = mean(ballots, (b) => b.length);
  const topShare = mean(ballots, (b) => b[0] / sum(b));
  const width = Math.max(...ballots.map((b) => b.length));
  // Average ballot shape: mean points given to 1st, 2nd, 3rd... favourite.
  const shape = Array.from({ length: width }, (_, i) => mean(ballots, (b) => b[i] || 0));
  const allIn = ballots.filter((b) => b.length === 1).length;
  return { ballots: ballots.length, songsPerRound, topShare, shape, allIn, maxSingle: Math.max(...ballots.map((b) => b[0])) };
}

export function playerProfile(model, player, matrix = voteMatrix(model)) {
  const last = model.lastScoredRound;
  const standingRows = model.scoredRounds.map((r) => model.standingsByRound.get(r).get(player)).filter(Boolean);
  const final = standingRows[standingRows.length - 1] || null;
  const subs = model.submissions
    .filter((s) => s.submitter === player)
    .map((s) => ({ ...s, fieldSize: (model.subsByRound.get(s.round) || []).length }))
    .sort((a, b) => a.round - b.round);
  const played = subs.length;
  const wins = subs.filter((s) => s.rank === 1);
  const podiums = subs.filter((s) => s.rank <= 3);
  const best = played ? Math.max(...subs.map((s) => s.points)) : 0;
  const worst = played ? Math.min(...subs.map((s) => s.points)) : 0;
  const penalties = standingRows.filter((r) => r.didNotVote);
  const penaltySongs = subs.filter((s) => s.didNotVote);

  const fans = model.players
    .filter((p) => p !== player)
    .map((p) => matrix.get(p, player))
    .filter((c) => c && c.sharedRounds > 0)
    .sort((a, b) => b.points - a.points || b.perRound - a.perRound);
  const favourites = model.players
    .filter((p) => p !== player)
    .map((p) => matrix.get(player, p))
    .filter((c) => c && c.sharedRounds > 0)
    .sort((a, b) => b.points - a.points || b.perRound - a.perRound);

  const artistCounts = new Map();
  for (const s of subs) {
    const k = s.artist;
    artistCounts.set(k, (artistCounts.get(k) || 0) + 1);
  }
  const artists = [...artistCounts.entries()]
    .map(([artist, count]) => ({ artist, count }))
    .sort((a, b) => b.count - a.count || byName(a.artist, b.artist));

  const received = model.votes.filter((v) => v.submitter === player);
  const given = model.votes.filter((v) => v.voter === player);

  return {
    player,
    name: model.displayName(player),
    total: final?.total ?? 0,
    position: final?.position ?? null,
    afterRound: last,
    roundsPlayed: played,
    roundsAvailable: model.scoredRounds.length,
    firstRound: subs[0]?.round ?? null,
    lastRound: subs[played - 1]?.round ?? null,
    wins,
    podiums,
    averageFinish: played ? mean(subs, (s) => s.rank) : null,
    averageField: played ? mean(subs, (s) => s.fieldSize) : null,
    averagePoints: played ? mean(subs, (s) => s.points) : null,
    averageVotesEarned: played ? mean(subs, (s) => s.pointsBeforePenalty) : null,
    // Rounds with a song and a vote: no-vote rounds left out entirely, not counted as zero.
    roundsVoted: subs.filter((s) => !s.didNotVote).length,
    // Wipeout rounds they had a song in, and how many of those they were wiped out of.
    wipeoutRounds: model.wipeouts.rounds.filter((r) => subs.some((s) => s.round === r)),
    wipedOut: model.wipeouts.rounds.filter((r) => model.wipeouts.players.has(`${r}|${player}`)),
    averagePointsVoted: subs.some((s) => !s.didNotVote) ? mean(subs.filter((s) => !s.didNotVote), (s) => s.points) : null,
    consistency: played > 2 ? deviation(subs, (s) => s.pointsBeforePenalty) : null,
    bestSongs: subs.filter((s) => s.points === best),
    worstSongs: subs.filter((s) => s.points === worst),
    fans,
    favourites,
    style: votingStyle(model, player),
    artists,
    penalties: penalties.map((r) => r.round),
    penaltyPointsLost: sum(penaltySongs, (s) => s.pointsBeforePenalty - s.points),
    joinedAfter: model.joinedAfter(player),
    // Rounds from before they joined aren't misses.
    missedRounds: model.scoredRounds.filter((r) => model.hadJoined(r, player) && !model.didSubmit(r, player)),
    commentsReceived: received.filter((v) => v.comment).length,
    commentsGiven: given.filter((v) => v.comment).length,
    songs: subs,
  };
}

/** All profiles, plus a league-relative label for each player's voting style. */
export function allProfiles(model) {
  const matrix = voteMatrix(model);
  const profiles = model.players.map((p) => playerProfile(model, p, matrix));
  const withStyle = profiles.filter((p) => p.style);
  const med = median(withStyle, (p) => p.style.songsPerRound) ?? 0;
  const sorted = [...withStyle].sort((a, b) => b.style.songsPerRound - a.style.songsPerRound);
  sorted.forEach((p, i) => {
    p.style.spreadRank = i + 1;
    p.style.leagueMedian = med;
    const third = sorted.length / 3;
    p.style.label = i < third ? 'spreader' : i >= sorted.length - third ? 'piler' : 'balanced';
  });
  return profiles.sort((a, b) => (a.position ?? 99) - (b.position ?? 99) || b.total - a.total || byName(a.player, b.player));
}

/* ------------------------------------------------------------------ archive */

export function archiveRows(model) {
  return model.submissions.map((s) => ({
    ...s,
    commentCount: (model.votesBySub.get(s.id) || []).filter((v) => v.comment).length,
  }));
}

/** Spotify links in round order (then finishing order), each track once. */
export function uniqueLinks(list) {
  const seen = new Set();
  const out = [];
  for (const r of [...list].sort((a, b) => a.round - b.round || a.rank - b.rank)) {
    const key = r.spotifyId || r.spotifyLink;
    if (!r.spotifyLink || seen.has(key)) continue;
    seen.add(key);
    out.push(r.spotifyLink);
  }
  return out;
}

/**
 * How often each player finished in each position: counts[0] is wins, counts[1] seconds and so on.
 * Joint places count for everyone in them. `places` runs to the lowest finish anyone had.
 */
export function finishCounts(model) {
  const scored = model.submissions.filter((s) => s.rank && model.scoredRounds.includes(s.round));
  const places = Math.max(0, ...scored.map((s) => s.rank));
  const rows = model.players.map((player) => {
    const own = scored.filter((s) => s.submitter === player);
    return { player, rounds: own.length, counts: Array.from({ length: places }, (_, i) => own.filter((s) => s.rank === i + 1).length) };
  }).filter((d) => d.rounds);
  return { places, rows };
}
