// Joins the four CSVs into one indexed model. Pure: give it CSV text, get data back.
import {
  parseCsv, typeRounds, typeSubmissions, typeVotes, typeStandings, typePlayers, typeNotes,
  typeSeason, spotifyPlaylistId, typeCommentary, typeWipeouts, typeLanguages, typeQuiz, typeNames,
} from './parse.js';

const byName = (a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' });

/**
 * Build the model from CSV text.
 * @param {{rounds:string, submissions:string, votes:string, standings:string, players?:string, notes?:string, season?:string, commentary?:string, wipeouts?:string, languages?:string, quiz?:string, names?:string}} texts
 */
export function modelFromTexts(texts) {
  const names = typeNames(parseCsv(texts.names || ''));
  const submissions = typeSubmissions(parseCsv(texts.submissions)).map((s) => ({ ...s, ...names.get(s.spotifyId) }));
  const renamed = new Map(submissions.filter((s) => names.has(s.spotifyId)).map((s) => [s.id, s]));
  const votes = typeVotes(parseCsv(texts.votes)).map((v) => {
    const s = renamed.get(v.id);
    return s ? { ...v, track: s.track, artist: s.artist } : v;
  });
  return buildModel({
    rounds: typeRounds(parseCsv(texts.rounds)),
    submissions,
    votes,
    standings: typeStandings(parseCsv(texts.standings)),
    players: typePlayers(parseCsv(texts.players || '')),
    notes: typeNotes(parseCsv(texts.notes || '')),
    season: typeSeason(parseCsv(texts.season || '')),
    commentary: typeCommentary(parseCsv(texts.commentary || '')),
    wipeouts: typeWipeouts(parseCsv(texts.wipeouts || '')),
    languages: typeLanguages(parseCsv(texts.languages || '')),
    quiz: typeQuiz(parseCsv(texts.quiz || '')),
  });
}

/** Points each voter hands out per round this season (it has changed over the years): the most common ballot total. */
function usualBallot(votes) {
  const ballots = new Map();
  for (const v of votes) {
    const key = `${v.round}|${v.voter}`;
    ballots.set(key, (ballots.get(key) || 0) + v.points);
  }
  const counts = new Map();
  for (const total of ballots.values()) if (total > 0) counts.set(total, (counts.get(total) || 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? 0;
}

export function buildModel({ rounds, submissions, votes, standings, players = [], notes = [], season = {}, commentary = [], wipeouts = [], languages = [], quiz = [] }) {
  // Every username seen anywhere, in a stable (alphabetical) order. Colours key off this order.
  const names = new Set();
  for (const s of standings) names.add(s.player);
  for (const s of submissions) names.add(s.submitter);
  for (const v of votes) { names.add(v.voter); names.add(v.submitter); }
  const playerList = [...names].filter(Boolean).sort(byName);

  const playerMeta = new Map(players.map((p) => [p.player, p]));
  /** The last round played before this player joined; 0 for anyone there from the start. */
  const joinedAfter = (p) => playerMeta.get(p)?.joinedAfter || 0;
  const displayName = (p) => playerMeta.get(p)?.displayName || p;

  // Rounds: rounds.csv is the master list. Fall back to rounds seen in other files.
  const roundMap = new Map(rounds.map((r) => [r.round, r]));
  for (const s of submissions) {
    if (!roundMap.has(s.round)) {
      roundMap.set(s.round, {
        round: s.round, theme: s.theme, description: '', status: 'Completed', completed: true,
        date: null, submissionCount: 0, playlist: '',
      });
    }
  }
  const roundList = [...roundMap.values()].sort((a, b) => a.round - b.round);

  const wipedOut = new Set(wipeouts.filter((w) => w.player).map((w) => `${w.round}|${w.player}`));
  for (const s of submissions) s.wipedOut = wipedOut.has(`${s.round}|${s.submitter}`);

  const subsByRound = new Map(roundList.map((r) => [r.round, []]));
  const subById = new Map();
  for (const s of submissions) {
    subsByRound.get(s.round)?.push(s);
    subById.set(s.id, s);
  }
  for (const list of subsByRound.values()) {
    list.sort((a, b) => a.rank - b.rank || b.points - a.points || byName(a.submitter, b.submitter));
  }

  const votesBySub = new Map();
  const votesByRound = new Map();
  for (const v of votes) {
    if (!votesBySub.has(v.id)) votesBySub.set(v.id, []);
    votesBySub.get(v.id).push(v);
    if (!votesByRound.has(v.round)) votesByRound.set(v.round, []);
    votesByRound.get(v.round).push(v);
  }
  for (const list of votesBySub.values()) {
    list.sort((a, b) => b.points - a.points || byName(a.voter, b.voter));
  }

  // Standings: rounds with a full standings table are the "scored" rounds.
  const standingsByRound = new Map();
  for (const s of standings) {
    if (!standingsByRound.has(s.round)) standingsByRound.set(s.round, new Map());
    standingsByRound.get(s.round).set(s.player, s);
  }
  const scoredRounds = [...standingsByRound.keys()].sort((a, b) => a - b);
  const lastScoredRound = scoredRounds.length ? scoredRounds[scoredRounds.length - 1] : 0;

  // Who voted (gave >0 points) and who submitted, per round.
  const voted = new Map(); // round -> Set(player)
  const pointsGiven = new Map(); // `${round}|${player}` -> total points given
  for (const v of votes) {
    if (v.points <= 0) continue;
    if (!voted.has(v.round)) voted.set(v.round, new Set());
    voted.get(v.round).add(v.voter);
    const k = `${v.round}|${v.voter}`;
    pointsGiven.set(k, (pointsGiven.get(k) || 0) + v.points);
  }
  const submittedIn = new Map(); // round -> Set(player)
  for (const s of submissions) {
    if (!submittedIn.has(s.round)) submittedIn.set(s.round, new Set());
    submittedIn.get(s.round).add(s.submitter);
  }

  const noteMap = new Map();
  for (const n of notes) noteMap.set(n.round, [...(noteMap.get(n.round) || []), n.note]);

  return {
    rounds: roundList,
    roundByNumber: roundMap,
    submissions,
    votes,
    standings,
    players: playerList,
    playerMeta,
    displayName,
    joinedAfter,
    hadJoined: (round, player) => round > joinedAfter(player),
    subsByRound,
    subById,
    votesBySub,
    votesByRound,
    standingsByRound,
    scoredRounds,
    lastScoredRound,
    totalRounds: roundList.length,
    voted,
    pointsGiven,
    ballotPoints: usualBallot(votes),
    submittedIn,
    notes: noteMap,
    languages,
    commentary: new Map(commentary.map((c) => [c.round, c.text])),
    // Wipeout rounds (any round named in wipeouts.csv) and who was wiped out in each.
    wipeouts: {
      rounds: [...new Set(wipeouts.map((w) => w.round))].sort((a, b) => a - b),
      players: wipedOut,
    },
    // The whole-season Spotify playlist, if data/season.csv names one.
    seasonPlaylist: (() => {
      const id = spotifyPlaylistId(season['season playlist']);
      return id ? { id, url: `https://open.spotify.com/playlist/${id}`, embed: `https://open.spotify.com/embed/playlist/${id}` } : null;
    })(),
    // Comments picked for the quiz (see quiz.js).
    quizPicks: new Map(quiz.map((q) => [q.player, q])),
    // Which nameplate this season's paper ran with (see src/sections/nameplate.js).
    masthead: (season.masthead || '').trim().toLowerCase(),
    // A front page written for this season. If it's tied to a round, it only runs while that's the latest one.
    frontPage: season.headline && (!season['headline after round'] || Number(season['headline after round']) === lastScoredRound)
      ? { headline: season.headline, standfirst: season.standfirst || '' } : null,
    didVote: (round, player) => voted.get(round)?.has(player) ?? false,
    didSubmit: (round, player) => submittedIn.get(round)?.has(player) ?? false,
  };
}
