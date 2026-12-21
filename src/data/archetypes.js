// Player archetypes: each player gets the one archetype their numbers stand out for most.
// Pure and DOM-free. Every archetype scores players on one measure; scores are z-scores among
// the players it applies to, and players are matched to archetypes greedily, strongest match first,
// so no two players share one (except the catch-all at the end).
import { mean, deviation } from 'd3-array';
import { allProfiles } from './stats.js';
import { zerosGiven } from './trivia.js';

const pct = (x) => `${Math.round(x * 100)}%`;
const one = (x) => (Math.round(x * 10) / 10).toFixed(1);
const plural = (n, unit, units = `${unit}s`) => `${n} ${n === 1 ? unit : units}`;
const ordinal = (n) => {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
};

/**
 * The catalogue. `part` marks the archetypes for players who played under half the rounds;
 * everything else is for regulars. `value` is the measure (higher = more of it),
 * `ok` an optional minimum, `reason` the line built from that player's numbers.
 */
export const CATALOGUE = [
  { key: 'headliner', name: 'The Headliner', icon: '🎤', field: 'Music',
    tagline: 'Top of the bill. Everyone else is the support act.',
    value: (f) => f.wins, reason: (f) => `${plural(f.wins, 'round win')} in ${f.played} rounds.` },
  { key: 'kingmaker', name: 'The Kingmaker', icon: '👑', field: 'Politics',
    tagline: 'Doesn’t need to win. Decides who does.',
    value: (f) => f.toWinner, reason: (f) => `${pct(f.toWinner)} of their points went to the song that won the round.` },
  { key: 'liner-notes', name: 'The Liner-Notes Writer', icon: '📝', field: 'Music',
    tagline: 'Every vote comes with an essay.',
    value: (f) => f.words, ok: (f) => f.comments >= 20,
    reason: (f) => `${f.comments.toLocaleString('en-GB')} comments, about ${f.wordsPerComment} words each.` },
  { key: 'mainstay', name: 'The Mainstay', icon: '🏛️', field: 'Architecture',
    tagline: 'Rarely missing from the team photo.',
    value: (f) => f.podiums / f.played, reason: (f) => `${f.podiums} top-three finishes in ${f.played} rounds.` },
  { key: 'metronome', name: 'The Metronome', icon: '🎼', field: 'Music',
    tagline: 'Never rushes, never drags.',
    value: (f) => -f.sd, reason: (f) => `Scores usually land within ${one(f.sd)} points of a ${one(f.avg)} average.` },
  { key: 'wildcard', name: 'The Wildcard', icon: '🃏', field: 'Sport',
    tagline: 'Could win it, could finish last. Often does both.',
    value: (f) => f.sd, reason: (f) => `${plural(f.wins, 'win')} and ${plural(f.lasts, 'last place')}, give or take ${one(f.sd)} points a round.` },
  { key: 'finisher', name: 'The Finisher', icon: '⚽', field: 'Sport',
    tagline: 'One sight of goal is all it takes.',
    value: (f) => f.wins / f.podiums, ok: (f) => f.podiums >= 4,
    reason: (f) => `${plural(f.wins, 'win')} from ${f.podiums} podium finishes.` },
  { key: 'understudy', name: 'The Understudy', icon: '🎭', field: 'Theatre',
    tagline: 'Knows every line. Still waiting for the lead role.',
    value: (f) => f.seconds / f.played, ok: (f) => f.seconds >= 3, reason: (f) => `${plural(f.seconds, 'second place')}, against ${plural(f.wins, 'win')}.` },
  { key: 'hare', name: 'The Hare', icon: '🐇', field: 'Literature',
    tagline: 'Flew out of the blocks. The tortoise is still coming.',
    value: (f) => f.firstHalf - f.secondHalf, ok: (f) => f.firstHalf > f.secondHalf,
    reason: (f) => `${one(f.firstHalf)} points a round in the first half of the season, ${one(f.secondHalf)} in the second.` },
  { key: 'late-bloomer', name: 'The Late Bloomer', icon: '🌱', field: 'Literature',
    tagline: 'Took a while to warm up. Then really warmed up.',
    value: (f) => f.secondHalf - f.firstHalf, ok: (f) => f.secondHalf > f.firstHalf,
    reason: (f) => `${one(f.firstHalf)} points a round in the first half of the season, ${one(f.secondHalf)} in the second.` },
  { key: 'curator', name: 'The Curator', icon: '🖼️', field: 'Art',
    tagline: 'Exacting standards. Not everything makes the wall.',
    value: (f) => f.zeroShare, reason: (f) => `${pct(f.zeroShare)} of the songs they voted on got nothing.` },
  { key: 'unreliable', name: 'The Unreliable Narrator', icon: '📖', field: 'Literature',
    tagline: 'Brilliant company, but don’t count on the ballot.',
    value: (f) => f.penalties, ok: (f) => f.penalties >= 2, reason: (f) => `${plural(f.penalties, 'missed vote')} across the season.` },
  { key: 'soloist', name: 'The Soloist', icon: '🎻', field: 'Music',
    tagline: 'One song a week gets the lot.',
    value: (f) => f.topShare, reason: (f) => `${pct(f.topShare)} of their points go to their favourite song each round.` },
  { key: 'ensemble', name: 'The Ensemble Player', icon: '🎺', field: 'Music',
    tagline: 'Shares the spotlight around.',
    value: (f) => f.songsPerRound, reason: (f) => `Points spread over ${one(f.songsPerRound)} songs a round.` },
  { key: 'avant-garde', name: 'The Avant-Gardist', icon: '🎨', field: 'Art',
    tagline: 'Loves the songs the rest of the room skipped.',
    value: (f) => f.backedRank, reason: (f) => `The songs they give points to finish ${ordinal(Math.round(f.backedRank))} on average.` },
  { key: 'stadium', name: 'The Stadium Act', icon: '🏟️', field: 'Music',
    tagline: 'Something for everyone in the crowd.',
    value: (f) => f.votersPerSong, reason: (f) => `${one(f.votersPerSong)} voters per song on average.` },
  { key: 'cult-hero', name: 'The Cult Hero', icon: '🕯️', field: 'Film',
    tagline: 'Fewer fans, bigger fans.',
    value: (f) => f.pointsPerVoter, reason: (f) => `${one(f.pointsPerVoter)} points from each voter who backs them.` },
  { key: 'marathon', name: 'The Marathon Runner', icon: '🏃', field: 'Sport',
    tagline: 'Every round, every ballot, no excuses.',
    value: () => 0, ok: (f) => f.played === f.rounds && f.penalties === 0, reason: (f) => `A song and a vote in all ${f.rounds} rounds.` },
  // Part-timers
  { key: 'guest-star', name: 'The Guest Star', icon: '🌟', field: 'Television', part: true,
    tagline: 'Dropped in, stole a few scenes, moved on.',
    value: (f) => f.wins / f.played, reason: (f) => `${plural(f.wins, 'win')} in ${plural(f.played, 'round')}.` },
  { key: 'cameo', name: 'The Cameo', icon: '🎬', field: 'Film', part: true,
    tagline: 'Blink and you’d miss them.',
    value: (f) => -f.played, reason: (f) => `${plural(f.played, 'round')} played.` },
];

/** Used when nothing fits: shared, never matched on numbers. */
export const FALLBACK = {
  key: 'session', name: 'The Session Musician', icon: '🎸', field: 'Music',
  tagline: 'Always there, rarely the frontman.', reason: (f) => `${f.played} rounds, ${one(f.avg)} points a round.`,
};

/** The measures each archetype reads, per player. */
export function archetypeFeatures(model) {
  const scored = new Set(model.scoredRounds);
  const rounds = model.scoredRounds.length;
  const half = model.scoredRounds[Math.floor((rounds - 1) / 2)] ?? 0;
  const zeros = new Map(zerosGiven(model).map((d) => [d.player, d]));
  return allProfiles(model).map((p) => {
    const subs = model.submissions.filter((s) => s.submitter === p.player && scored.has(s.round));
    const given = model.votes.filter((v) => v.voter === p.player && v.points > 0 && scored.has(v.round));
    const givenPoints = given.reduce((t, v) => t + v.points, 0);
    const toWinner = given.filter((v) => model.subById.get(v.id)?.rank === 1).reduce((t, v) => t + v.points, 0);
    const backedRank = givenPoints ? given.reduce((t, v) => t + v.points * (model.subById.get(v.id)?.rank ?? 0), 0) / givenPoints : 0;
    const comments = model.votes.filter((v) => v.voter === p.player && v.comment && scored.has(v.round));
    const words = comments.reduce((t, v) => t + v.comment.trim().split(/\s+/).length, 0);
    const lastRank = (r) => Math.max(...(model.subsByRound.get(r) || []).map((s) => s.rank));
    const first = subs.filter((s) => s.round <= half);
    const second = subs.filter((s) => s.round > half);
    const withVoters = subs.filter((s) => s.voters > 0);
    return {
      player: p.player,
      rounds,
      played: subs.length,
      part: subs.length < rounds / 2,
      wins: subs.filter((s) => s.rank === 1).length,
      seconds: subs.filter((s) => s.rank === 2).length,
      podiums: subs.filter((s) => s.rank <= 3).length,
      lasts: subs.filter((s) => s.rank === lastRank(s.round)).length,
      avg: mean(subs, (s) => s.pointsBeforePenalty) ?? 0,
      sd: deviation(subs, (s) => s.pointsBeforePenalty) ?? 0,
      firstHalf: mean(first, (s) => s.pointsBeforePenalty) ?? 0,
      secondHalf: mean(second, (s) => s.pointsBeforePenalty) ?? 0,
      votersPerSong: mean(subs, (s) => s.voters) ?? 0,
      pointsPerVoter: mean(withVoters, (s) => s.pointsBeforePenalty / s.voters) ?? 0,
      toWinner: givenPoints ? toWinner / givenPoints : 0,
      backedRank,
      comments: comments.length,
      words,
      wordsPerComment: comments.length ? Math.round(words / comments.length) : 0,
      zeroShare: zeros.get(p.player)?.share ?? 0,
      penalties: p.penalties.length,
      topShare: p.style?.topShare ?? 0,
      songsPerRound: p.style?.songsPerRound ?? 0,
    };
  });
}

/**
 * Assign one archetype per player.
 * @returns {Map<string, {key, name, icon, field, tagline, reason, z}>}
 */
export function archetypes(model) {
  const features = archetypeFeatures(model).filter((f) => f.played > 0);
  const candidates = [];
  for (const a of CATALOGUE) {
    const pool = features.filter((f) => Boolean(a.part) === f.part);
    const vals = pool.map((f) => a.value(f));
    const mu = mean(vals) ?? 0;
    const sd = deviation(vals) || 0;
    for (const f of pool) {
      if (a.ok && !a.ok(f)) continue;
      const v = a.value(f);
      if (!Number.isFinite(v)) continue;
      // With nothing to compare against (one player, or everyone level, as for the marathon),
      // a match sits just above "nothing stands out", and catalogue order breaks ties.
      const z = sd ? (v - mu) / sd : 0.05;
      if (z <= 0) continue;
      candidates.push({ a, f, z });
    }
  }
  candidates.sort((x, y) => y.z - x.z || CATALOGUE.indexOf(x.a) - CATALOGUE.indexOf(y.a));
  const out = new Map();
  const used = new Set();
  for (const { a, f, z } of candidates) {
    if (out.has(f.player) || used.has(a.key)) continue;
    out.set(f.player, { key: a.key, name: a.name, icon: a.icon, field: a.field, tagline: a.tagline, reason: a.reason(f), z });
    used.add(a.key);
  }
  for (const f of features) {
    if (!out.has(f.player)) out.set(f.player, { ...FALLBACK, reason: FALLBACK.reason(f), z: 0 });
  }
  return out;
}
