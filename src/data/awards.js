// End-of-season awards, computed from the data. Each award lists every tied winner.
import { voteMatrix, allProfiles } from './stats.js';

const MAX_SHOWN = 3;

/** Pick every item sharing the best value. `better(a, b)` > 0 means a beats b. */
export function winners(items, value, { lowest = false, tiebreak } = {}) {
  const valid = items.filter((d) => Number.isFinite(value(d)));
  if (!valid.length) return { top: [], value: null };
  const best = lowest ? Math.min(...valid.map(value)) : Math.max(...valid.map(value));
  const top = valid.filter((d) => Math.abs(value(d) - best) < 1e-9);
  if (tiebreak) top.sort(tiebreak);
  return { top, value: best };
}

/** A shared-winner award: the first few ties are `entries`, the rest go in `extra` (shown on demand). */
export function award(key, title, definition, top, toEntry) {
  const all = top.map(toEntry);
  return {
    key, title, definition,
    entries: all.slice(0, MAX_SHOWN),
    extra: all.slice(MAX_SHOWN),
    more: Math.max(0, all.length - MAX_SHOWN),
  };
}

/**
 * A top-three award. Places use the three best distinct values, so ties share a step
 * (e.g. 25, 18, 18, 16 → gold, two silvers, bronze). `entries` holds the winners.
 */
export function podiumAward(key, title, definition, items, value, toEntry, { minValue = -Infinity, medals = false } = {}) {
  const valid = items.filter((d) => Number.isFinite(value(d)) && value(d) > minValue);
  const values = [...new Set(valid.map(value))].sort((a, b) => b - a).slice(0, 3);
  const podium = values.map((v, i) => ({
    place: i + 1,
    value: v,
    entries: valid.filter((d) => value(d) === v).map((d) => toEntry(d, v)),
  }));
  return { key, title, definition, podium, medals, entries: podium[0]?.entries || [], extra: [], more: 0 };
}

/** Group a sorted list of rounds into consecutive spells, e.g. [3,4,5,9] → [[3,5],[9,9]]. */
function spells(rounds, allRounds) {
  const out = [];
  for (const r of rounds) {
    const last = out[out.length - 1];
    if (last && allRounds.indexOf(r) === allRounds.indexOf(last[1]) + 1) last[1] = r;
    else out.push([r, r]);
  }
  return out;
}

export const songRef = (s) => ({
  season: s.season, round: s.round, theme: s.theme, track: s.track, artist: s.artist, submitter: s.submitter, spotifyLink: s.spotifyLink, id: s.id,
});

/** Rounds where two or more songs finished level on the winning score. `winners` came first on Music League's tiebreak. */
export function deadHeats(model) {
  return model.scoredRounds.map((round) => {
    const songs = model.subsByRound.get(round) || [];
    const best = Math.max(0, ...songs.map((s) => s.points));
    const level = songs.filter((s) => best > 0 && s.points === best);
    return { round, points: best, level: level.map((s) => s.submitter), winners: level.filter((s) => s.rank === 1).map((s) => s.submitter) };
  }).filter((d) => d.level.length > 1);
}

export const times = (x) => (x === 1 ? 'once' : x === 2 ? 'twice' : `${x} times`);

/** Songs that finished last in their round, joint last places included. */
export const lastPlaces = (model) => model.scoredRounds.flatMap((round) => {
  const songs = model.subsByRound.get(round) || [];
  const lowest = Math.max(...songs.map((s) => s.rank));
  return songs.length > 1 && lowest > 1 ? songs.filter((s) => s.rank === lowest) : [];
});

/** Times a player won a round and then came last in the very next one: [{ player, round, next }]. */
export function heroesToZero(model) {
  const last = new Set(lastPlaces(model).map((s) => `${s.round}|${s.submitter}`));
  return model.scoredRounds.slice(0, -1).flatMap((round, i) => {
    const next = model.scoredRounds[i + 1];
    return (model.subsByRound.get(round) || []).filter((s) => s.rank === 1 && last.has(`${next}|${s.submitter}`))
      .map((s) => ({ player: s.submitter, round, next }));
  });
}

/** The way back: times a player came last and then won the very next round. Same shape as heroesToZero(). */
export function zeroesToHero(model) {
  const last = lastPlaces(model);
  return model.scoredRounds.slice(0, -1).flatMap((round, i) => {
    const next = model.scoredRounds[i + 1];
    const won = new Set((model.subsByRound.get(next) || []).filter((s) => s.rank === 1).map((s) => s.submitter));
    return last.filter((s) => s.round === round && won.has(s.submitter)).map((s) => ({ player: s.submitter, round, next }));
  });
}

/**
 * How each voter's favourites got on: rounds they voted in, and rounds where their top song finished
 * in the bottom half. With joint favourites, all of them have to.
 */
export function kissesOfDeath(model) {
  const by = new Map(model.players.map((player) => [player, { player, rounds: 0, doomed: 0 }]));
  for (const round of model.scoredRounds) {
    const songs = new Map((model.subsByRound.get(round) || []).map((s) => [s.id, s]));
    const ballots = new Map();
    for (const v of model.votesByRound.get(round) || []) if (v.points > 0) ballots.set(v.voter, [...(ballots.get(v.voter) || []), v]);
    for (const [voter, votes] of ballots) {
      const best = Math.max(...votes.map((v) => v.points));
      const d = by.get(voter);
      d.rounds += 1;
      if (votes.filter((v) => v.points === best).every((v) => songs.get(v.id)?.rank > songs.size / 2)) d.doomed += 1;
    }
  }
  return [...by.values()].filter((d) => d.rounds);
}

/** Dead heats won and entered, per player who has won at least one, best first. */
export function deadHeatWins(heats) {
  const by = new Map();
  for (const h of heats) {
    for (const p of h.level) {
      const d = by.get(p) || { player: p, wins: 0, entered: 0, rounds: [] };
      d.entered += 1;
      if (h.winners.includes(p)) { d.wins += 1; d.rounds.push(h.round); }
      by.set(p, d);
    }
  }
  return [...by.values()].filter((d) => d.wins).sort((a, b) => b.wins - a.wins || a.entered - b.entered || a.player.localeCompare(b.player));
}

export function computeAwards(model) {
  const out = [];
  const subs = model.submissions;
  if (!subs.length) return out;
  const n = (x, unit) => `${x} ${unit}${x === 1 ? '' : 's'}`;
  const pct = (x) => `${Math.round(x * 100)}%`;
  const one = (x) => (Math.round(x * 10) / 10).toFixed(1);

  // 1. Song of the year: gold, silver and bronze
  out.push(podiumAward('song-of-the-year', 'Song of the Year', 'Most points scored by a single song.', subs, (s) => s.points, (s, v) => ({
    song: songRef(s), player: s.submitter, figure: n(v, 'point'), detail: `${n(s.voters, 'voter')}, round ${s.round}`,
  }), { medals: true }));

  // 2. Crowd pleaser
  {
    const { top, value } = winners(subs, (s) => s.voters, { tiebreak: (a, b) => b.points - a.points || a.round - b.round });
    out.push(award('crowd-pleaser', 'The Crowd Pleaser', 'Most people giving points to one song.', top, (s) => ({
      song: songRef(s), player: s.submitter, figure: n(value, 'voter'), detail: `${n(s.points, 'point')}`,
    })));
  }

  // 3. Biggest single vote (grouped by voter when one person did it more than once)
  {
    const votes = model.votes.filter((v) => v.points > 0);
    const { top, value } = winners(votes, (v) => v.points);
    const byVoter = new Map();
    for (const v of top) byVoter.set(v.voter, [...(byVoter.get(v.voter) || []), v]);
    const groups = [...byVoter.values()].sort((a, b) => b.length - a.length);
    out.push(award('biggest-vote', 'All Eggs in One Basket', 'The biggest single vote of the season.', groups, (vs) => ({
      player: vs[0].voter,
      song: vs.length === 1 ? songRef(model.subById.get(vs[0].id) || vs[0]) : null,
      songs: vs.map((v) => songRef(model.subById.get(v.id) || v)),
      showSongs: vs.length > 1,
      figure: vs.length === 1 ? n(value, 'point') : `${n(value, 'point')}, ${vs.length} times`,
      detail: vs.length === 1
        ? `from ${model.displayName(vs[0].voter)} to ${model.displayName(vs[0].submitter)}`
        : `all ${value} of their points on one song, ${vs.length} times`,
    })));
  }

  const profiles = allProfiles(model);
  // Voting-style awards only count regular voters, so early leavers don't skew them.
  const voters = profiles.filter((p) => p.style && p.style.ballots >= model.scoredRounds.length / 2);

  // 4. Most generous voter: spreads points over the most songs
  {
    const { top, value } = winners(voters, (p) => p.style.songsPerRound);
    out.push(award('spreader', 'The Philanthropist', 'Shares their points across the most songs per round, on average.', top, (p) => ({
      player: p.player, figure: `${one(value)} songs a round`, detail: `top pick gets ${pct(p.style.topShare)} of their points`,
    })));
  }

  // 5. Most concentrated voter
  {
    const { top, value } = winners(voters, (p) => p.style.topShare);
    out.push(award('piler', 'Picks a Favourite', 'Gives the biggest share of their points to their top song each round.', top, (p) => ({
      player: p.player, figure: `${pct(value)} to their top pick`, detail: `${one(p.style.songsPerRound)} songs a round`,
    })));
  }

  // 6. Most comments received (song)
  {
    const withCounts = subs.map((s) => ({ s, c: (model.votesBySub.get(s.id) || []).filter((v) => v.comment).length }));
    const { top, value } = winners(withCounts, (d) => d.c);
    out.push(award('most-discussed', 'Most Talked About', 'Song with the most comments from other players.', top, ({ s }) => ({
      song: songRef(s), player: s.submitter, figure: n(value, 'comment'), detail: `${n(s.points, 'point')}`,
    })));
  }

  // 7. Chattiest voter (top three)
  out.push(podiumAward('chattiest', 'Letters to the Editor', 'Wrote the most comments on other people’s songs.', profiles, (p) => p.commentsGiven, (p, v) => ({
    player: p.player, figure: n(v, 'comment'), detail: `over ${n(p.roundsPlayed, 'round')} played`,
  }), { minValue: 0 }));

  // 8. Most repeated artist
  {
    const counts = new Map();
    for (const s of subs) {
      const k = s.artist.toLowerCase();
      if (!counts.has(k)) counts.set(k, { artist: s.artist, songs: [] });
      counts.get(k).songs.push(s);
    }
    const list = [...counts.values()];
    const { top, value } = winners(list, (d) => d.songs.length);
    out.push(award('repeat-artist', 'Back by Popular Demand', 'Artist submitted most often across the league.', top, (d) => ({
      artist: d.artist, figure: n(value, 'song'),
      detail: `by ${[...new Set(d.songs.map((s) => model.displayName(s.submitter)))].join(', ')}`,
      songs: d.songs.map(songRef),
    })));
  }

  // Round-level awards
  const roundStats = model.rounds
    .map((r) => {
      const list = [...(model.subsByRound.get(r.round) || [])].sort((a, b) => b.points - a.points);
      if (list.length < 2) return null;
      return { round: r, first: list[0], second: list[1], margin: list[0].points - list[1].points };
    })
    .filter(Boolean);

  // 9. Closest round
  {
    const { top, value } = winners(roundStats, (d) => d.margin, { lowest: true, tiebreak: (a, b) => a.round.round - b.round.round });
    out.push(award('closest-round', 'Photo Finish', 'Smallest gap between the winner and the runner-up.', top, (d) => ({
      round: d.round.round, theme: d.round.theme, song: songRef(d.first), player: d.first.submitter,
      figure: value === 0 ? 'dead heat' : `won by ${n(value, 'point')}`,
      detail: value === 0
        ? `level on ${d.first.points} with “${d.second.track}”, first on Music League’s tiebreak`
        : `${d.first.points}–${d.second.points} over “${d.second.track}”`,
    })));

    // 9a. Pressure Cooker: a note on the same card for whoever wins the dead heats
    const cooker = winners(deadHeatWins(deadHeats(model)), (d) => d.wins);
    if (cooker.top.length) {
      out[out.length - 1].note = {
        key: 'pressure-cooker', title: 'Pressure Cooker', definition: 'Most dead heats won.',
        entries: cooker.top.map((d) => ({
          player: d.player, figure: `${n(d.wins, 'dead heat')} won`,
          detail: `of ${d.entered} they were in: ${d.rounds.length === 1 ? 'round' : 'rounds'} ${d.rounds.join(', ')}`,
        })),
      };
    }
  }

  // 10. Landslide
  {
    const { top, value } = winners(roundStats, (d) => d.margin);
    out.push(award('landslide', 'Landslide Victory', 'Biggest winning margin in a round.', top, (d) => ({
      round: d.round.round, theme: d.round.theme, song: songRef(d.first), player: d.first.submitter,
      figure: `won by ${n(value, 'point')}`, detail: `${d.first.points}–${d.second.points}`,
    })));
  }

  // 11. Vanishing Points: most points lost to a no-vote penalty (top three)
  {
    const penalised = subs.filter((s) => s.didNotVote && s.pointsBeforePenalty > s.points);
    if (penalised.length) {
      out.push(podiumAward('wipeout', 'Vanishing Points', 'Most points lost because the submitter didn’t vote that round.', penalised, (s) => s.pointsBeforePenalty - s.points, (s, v) => ({
        song: songRef(s), player: s.submitter, figure: `${n(v, 'point')} lost`,
        detail: `earned ${s.pointsBeforePenalty} from ${n(s.voters, 'voter')}, scored 0`,
      })));
    }
  }

  // 12. Most round wins (top three)
  out.push(podiumAward('most-wins', 'Serial Winner', 'Most rounds won.', profiles, (p) => p.wins.length, (p, v) => ({
    player: p.player, figure: n(v, 'win'), detail: `${n(p.podiums.length, 'podium')} in ${n(p.roundsPlayed, 'round')}`,
  }), { minValue: 0 }));

  // 12c. Last places, wins followed by last place, and doomed favourites
  {
    const lasts = lastPlaces(model);
    out.push(podiumAward('wooden-spoon', 'The Wooden Spoon', 'Most last places in a round, joint ones included.', profiles, (p) => lasts.filter((s) => s.submitter === p.player).length, (p, v) => ({
      player: p.player, figure: n(v, 'last place'), detail: `in ${n(p.roundsPlayed, 'round')}`,
    }), { minValue: 0 }));

    // Hero to Zero, with Zero to Hero on the back of the same card.
    const most = (moves, detail) => {
      const by = model.players.map((player) => ({ player, moves: moves.filter((f) => f.player === player) })).filter((d) => d.moves.length);
      return winners(by, (d) => d.moves.length).top.map((d) => ({
        player: d.player, figure: times(d.moves.length), detail: d.moves.map(detail).join('; '),
      }));
    };
    const falls = most(heroesToZero(model), (f) => `won round ${f.round}, last in ${f.next}`);
    const rises = most(zeroesToHero(model), (f) => `last in round ${f.round}, won ${f.next}`);
    const zeroToHero = ['zero-to-hero', 'Zero to Hero', 'Came last in a round, then won the very next one, most often.'];
    if (falls.length) {
      out.push(award('hero-to-zero', 'Hero to Zero', 'Won a round, then came last in the very next one, most often.', falls, (d) => d));
      const [key, title, definition] = zeroToHero;
      if (rises.length) out[out.length - 1].note = { key, title, definition, entries: rises };
    } else if (rises.length) out.push(award(...zeroToHero, rises, (d) => d));

    const kisses = kissesOfDeath(model).filter((d) => d.rounds >= model.scoredRounds.length / 2);
    out.push(podiumAward('kiss-of-death', 'Kiss of Death', 'Whose favourite song of the round most often finishes in the bottom half. Players who voted in at least half the rounds.', kisses, (d) => d.doomed / d.rounds, (d, v) => ({
      player: d.player, figure: `${Math.round(v * 100)}% doomed`, detail: `${d.doomed} of ${n(d.rounds, 'round')}`,
    }), { minValue: 0 }));
  }

  // 12a. Weeks at number one: every player who ever led the overall standings
  {
    const led = new Map();
    for (const r of model.scoredRounds) {
      for (const row of model.standingsByRound.get(r).values()) {
        if (row.position !== 1) continue;
        if (!led.has(row.player)) led.set(row.player, []);
        led.get(row.player).push(r);
      }
    }
    if (led.size) {
      const ranking = [...led.entries()]
        .map(([player, rounds]) => ({ player, rounds, value: rounds.length, spells: spells(rounds, model.scoredRounds) }))
        .sort((a, b) => b.value - a.value || a.rounds[0] - b.rounds[0]);
      const current = ranking.filter((d) => d.rounds.includes(model.lastScoredRound)).map((d) => d.player);
      out.push({
        key: 'weeks-top', title: 'Weeks at Number One',
        definition: 'Rounds spent top of the overall standings. Joint leaders both count. Everyone who ever led is listed.',
        ranking: ranking.map((d) => ({
          player: d.player,
          value: d.value,
          figure: n(d.value, 'round'),
          detail: `${d.value === 1 ? 'Round' : 'Rounds'} ${d.spells.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(', ')}${current.includes(d.player) ? (model.lastScoredRound === model.totalRounds ? ' · finished top' : ' · top now') : ''}`,
        })),
        entries: [], extra: [], more: 0,
      });
    }
  }

  // 12b. Most podiums (top three)
  out.push(podiumAward('most-podiums', 'Regular on the Rostrum', 'Most top-three finishes in a round.', profiles, (p) => p.podiums.length, (p, v) => ({
    player: p.player, figure: n(v, 'podium'), detail: `in ${n(p.roundsPlayed, 'round')}`,
  }), { minValue: 0 }));

  // 12c. Most second places (top three)
  out.push(podiumAward('distant-second', 'The Distant Second', 'Most runner-up finishes. So close, so often.', profiles, (p) => p.songs.filter((s) => s.rank === 2).length, (p, v) => ({
    player: p.player, figure: v === 1 ? '1 second place' : `${v} second places`, detail: `and ${n(p.wins.length, 'win')}`,
  }), { minValue: 0 }));

  // 13. Most consistent (votes earned, so penalties don't count), among regulars
  {
    const regulars = profiles.filter((p) => p.consistency !== null && p.roundsPlayed >= model.scoredRounds.length / 2);
    const { top, value } = winners(regulars, (p) => p.consistency, { lowest: true });
    out.push(award('steady', 'Steady Eddie', 'Least variation in points earned from votes, among players with at least half the rounds played.', top, (p) => ({
      player: p.player, figure: `±${one(value)} points`, detail: `averaging ${one(p.averageVotesEarned)} a round`,
    })));

    // 13b. The opposite: most variation, same players and measure
    const spread = (player) => {
      const pts = subs.filter((s) => s.submitter === player && model.standingsByRound.has(s.round)).map((s) => s.pointsBeforePenalty);
      return { lo: Math.min(...pts), hi: Math.max(...pts) };
    };
    const most = winners(regulars, (p) => p.consistency);
    out.push(award('varied', 'Varied Fareed', 'Most variation in points earned from votes, among players with at least half the rounds played.', most.top, (p) => {
      const { lo, hi } = spread(p.player);
      return { player: p.player, figure: `±${one(most.value)} points`, detail: `anywhere from ${lo} to ${hi} a round` };
    }));
  }

  // 14. Mutual appreciation society: highest points per shared round in both directions
  {
    const m = voteMatrix(model);
    const pairs = [];
    const minShared = Math.max(3, Math.floor(model.scoredRounds.length / 4));
    for (let i = 0; i < m.players.length; i++) {
      for (let j = i + 1; j < m.players.length; j++) {
        const a = m.get(m.players[i], m.players[j]);
        const b = m.get(m.players[j], m.players[i]);
        if (!a || !b || a.sharedRounds < minShared || b.sharedRounds < minShared) continue;
        pairs.push({ a, b, score: (a.perRound + b.perRound) / 2 });
      }
    }
    const { top } = winners(pairs, (d) => d.score);
    out.push(award('mutual', 'Mutual Appreciation Society', `The two players who reward each other most, in points per round both took part (minimum ${minShared} rounds).`, top, (d) => ({
      players: [d.a.voter, d.a.submitter],
      figure: `${one(d.a.perRound)} and ${one(d.b.perRound)} a round`,
      detail: `${model.displayName(d.a.voter)} → ${model.displayName(d.a.submitter)}: ${d.a.points} pts · ${model.displayName(d.b.voter)} → ${model.displayName(d.b.submitter)}: ${d.b.points} pts`,
    })));
  }

  // 15. Most no-vote penalties
  {
    const offenders = profiles.filter((p) => p.penalties.length > 0);
    if (offenders.length) {
      out.push(podiumAward('forgetful', 'Dog Ate My Ballot', 'Most rounds submitted without voting (and so scoring zero).', offenders, (p) => p.penalties.length, (p, v) => ({
        player: p.player, figure: v === 1 ? '1 penalty' : `${v} penalties`,
        detail: `${n(p.penaltyPointsLost, 'point')} wiped`,
      })));
    }
  }

  // 15b. Rounds with no song submitted, for everyone, drawn as a strip of rounds
  {
    const rounds = model.scoredRounds;
    const rows = model.players.map((player) => {
      const missed = rounds.filter((r) => model.hadJoined(r, player) && !model.standingsByRound.get(r).get(player)?.submitted);
      return { player, missed, value: missed.length };
    }).sort((a, b) => b.value - a.value || model.displayName(a.player).localeCompare(model.displayName(b.player), 'en', { sensitivity: 'base' }));
    const missers = rows.filter((d) => d.value > 0);
    if (missers.length) {
      out.push({
        key: 'no-show', title: 'Dog Ate My Entire Music League App',
        definition: 'Rounds without a song submitted. Each square is a round; the filled ones got away.'
          + (missers.some((d) => model.joinedAfter(d.player)) ? ' Outlined ones were before they joined.' : ''),
        absences: {
          rounds,
          rows: missers.map((d) => ({ ...d, joinedAfter: model.joinedAfter(d.player), figure: `${d.value} ${d.value === 1 ? 'week' : 'weeks'} missed` })),
        },
        entries: [], extra: [], more: 0,
      });
    }

    // 15c. Perfect attendance: a song in every round
    const perfect = rows.filter((d) => d.value === 0);
    if (perfect.length) {
      const byPlayer = new Map(profiles.map((p) => [p.player, p]));
      out.push({
        key: 'ever-present', title: 'Dog Ate Nothing O’ Mine',
        definition: 'A song in every single round. Perfect attendance.',
        attendance: {
          total: rounds.length,
          rows: perfect.map((d) => {
            const missedVotes = byPlayer.get(d.player)?.penalties.length ?? 0;
            const late = model.joinedAfter(d.player);
            return {
              player: d.player,
              rounds: rounds.filter((r) => r > late).length,
              note: (late ? `Joined after round ${late}. ` : '') + (missedVotes ? `Missed ${missedVotes === 1 ? 'one vote' : `${missedVotes} votes`}` : 'Voted every round too'),
              votedEvery: missedVotes === 0,
            };
          }),
        },
        entries: [], extra: [], more: 0,
      });
    }
  }

  return out;
}
