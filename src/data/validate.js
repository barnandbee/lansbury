// Cross-checks between the CSVs. Used by the test suite and as a startup check in the browser.

/** Total `Points` per submitter in submissions.csv, counting rounds up to and including `round`. */
export function totalsFromSubmissions(model, round = model.lastScoredRound) {
  const totals = new Map(model.players.map((p) => [p, 0]));
  for (const s of model.submissions) {
    if (s.round <= round) totals.set(s.submitter, (totals.get(s.submitter) || 0) + s.points);
  }
  return totals;
}

/** `Total points` per player in standings.csv after `round`. */
export function totalsFromStandings(model, round = model.lastScoredRound) {
  const table = model.standingsByRound.get(round);
  const totals = new Map();
  if (!table) return totals;
  for (const [p, row] of table) totals.set(p, row.total);
  return totals;
}

/**
 * Check the files agree with each other. Returns a list of human-readable issues (empty = all good).
 * - submissions Points per player == standings Total points at the last scored round
 * - each song's votes add up to its "Points before penalty"
 * - Points is 0 when the submitter didn't vote, otherwise equals Points before penalty
 * - standings running totals add up round by round
 */
export function checkConsistency(model) {
  const issues = [];
  const round = model.lastScoredRound;
  if (!round) {
    issues.push('No standings found.');
    return { ok: false, issues, round };
  }

  const fromSubs = totalsFromSubmissions(model, round);
  const fromStandings = totalsFromStandings(model, round);
  for (const p of model.players) {
    const a = fromSubs.get(p) ?? 0;
    const b = fromStandings.get(p);
    if (b === undefined) issues.push(`${p} has no standings row after round ${round}.`);
    else if (a !== b) issues.push(`${p}: submissions add up to ${a} but standings say ${b} after round ${round}.`);
  }

  for (const s of model.submissions) {
    const votes = model.votesBySub.get(s.id) || [];
    const sum = votes.reduce((t, v) => t + v.points, 0);
    if (votes.length && sum !== s.pointsBeforePenalty) {
      issues.push(`${s.id}: votes add up to ${sum} but "Points before penalty" is ${s.pointsBeforePenalty}.`);
    }
    const expected = s.didNotVote ? 0 : s.pointsBeforePenalty;
    if (s.points !== expected) {
      issues.push(`${s.id}: Points is ${s.points}, expected ${expected}.`);
    }
  }

  for (const p of model.players) {
    let running = 0;
    for (const r of model.scoredRounds) {
      const row = model.standingsByRound.get(r)?.get(p);
      if (!row) continue;
      running += row.roundPoints;
      if (running !== row.total) {
        issues.push(`${p}: running total after round ${r} should be ${running}, standings say ${row.total}.`);
        break;
      }
    }
  }

  return { ok: issues.length === 0, issues, round, fromSubs, fromStandings };
}
