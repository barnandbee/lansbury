// Prints a compact fact sheet for each round, used to write data/round-commentary.csv.
// Usage: node scripts/round-facts.mjs [from] [to] [--season=2025]
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { modelFromTexts } from '../src/data/model.js';

const season = process.argv.find((a) => a.startsWith('--season='))?.slice(9);
const dir = fileURLToPath(new URL(season ? `../data/${season}/` : '../data/', import.meta.url));
const read = (f) => (existsSync(dir + f) ? readFileSync(dir + f, 'utf8') : '');
const model = modelFromTexts({
  rounds: read('rounds.csv'), submissions: read('submissions.csv'), votes: read('votes.csv'),
  standings: read('standings.csv'), players: read('players.csv'), notes: read('round-notes.csv'),
});
const [from = 1, to = model.lastScoredRound] = process.argv.slice(2).filter((a) => !a.startsWith('--')).map(Number);
const name = (p) => model.displayName(p);
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

const winsSoFar = new Map(); // player -> [rounds]
const lastSoFar = new Map();
const artistsSeen = new Map(); // artist -> [{round, player}]
let prevLeader = null;

for (const round of model.rounds) {
  const n = round.round;
  const subs = [...(model.subsByRound.get(n) || [])].sort((a, b) => a.rank - b.rank || b.points - a.points);
  if (!subs.length) continue;
  const st = model.standingsByRound.get(n);
  const prevSt = model.standingsByRound.get(n - 1);
  const winners = subs.filter((s) => s.rank === 1);
  const lastRank = Math.max(...subs.map((s) => s.rank));
  const losers = subs.filter((s) => s.rank === lastRank);
  const out = [];
  if (n >= from && n <= to) {
    out.push(`=== R${n} "${round.theme}" (${round.date?.toISOString().slice(0, 10) ?? '?'}) — ${clip(round.description.replace(/\s+/g, ' '), 220)}`);
    out.push('Songs: ' + subs.map((s) => `${s.rank}. ${s.track} – ${s.artist} [${name(s.submitter)}] ${s.points}${s.didNotVote ? ` (no vote, lost ${s.pointsBeforePenalty - s.points})` : ''} v${s.voters}`).join(' | '));
    const sorted = [...subs].sort((a, b) => b.points - a.points);
    out.push(`Margin 1st-2nd: ${sorted[0].points - sorted[1].points}. Notes: ${(model.notes.get(n) || []).join(' ') || '-'}`);
    // Callbacks
    const cb = [];
    for (const w of winners) {
      const prev = winsSoFar.get(w.submitter) || [];
      cb.push(prev.length ? `${name(w.submitter)} previous wins: R${prev.join(', R')}` : `${name(w.submitter)}'s FIRST win`);
    }
    for (const l of losers) {
      const prev = lastSoFar.get(l.submitter) || [];
      if (prev.length) cb.push(`${name(l.submitter)} previous last places: R${prev.join(', R')}`);
    }
    for (const s of subs) {
      const seen = artistsSeen.get(s.artist.toLowerCase());
      if (seen) cb.push(`${s.artist} also picked in ${seen.map((x) => `R${x.round} by ${name(x.player)}`).join(', ')}`);
    }
    out.push('Callbacks: ' + (cb.join('; ') || '-'));
    // Comments: winner's own comment + the longest voter comments
    const votes = (model.votesByRound.get(n) || []).filter((v) => v.comment);
    const pick = [...votes].sort((a, b) => b.comment.length - a.comment.length).slice(0, 4);
    const big = (model.votesByRound.get(n) || []).filter((v) => v.points >= 8).map((v) => `${name(v.voter)}→${v.track} ${v.points}`);
    if (big.length) out.push('Big votes (8+): ' + big.join(', '));
    for (const w of winners) if (w.comment) out.push(`Winner's note: "${clip(w.comment, 160)}"`);
    for (const v of pick) out.push(`  ${name(v.voter)} on ${v.track} (${v.points}): "${clip(v.comment.replace(/\s+/g, ' '), 150)}"`);
    if (st) {
      const table = [...st.values()].sort((a, b) => a.position - b.position);
      const leader = table[0];
      const moves = table.filter((r) => prevSt?.get(r.player)).map((r) => ({ p: r.player, d: prevSt.get(r.player).position - r.position })).filter((m) => Math.abs(m.d) >= 2);
      out.push(`Table: ${table.slice(0, 4).map((r) => `${r.position}. ${name(r.player)} ${r.total}`).join(', ')} … last ${name(table.at(-1).player)} ${table.at(-1).total}. Lead ${leader.total - table[1].total}.${prevLeader && prevLeader !== leader.player ? ` NEW LEADER (was ${name(prevLeader)})` : ''}`);
      if (moves.length) out.push('Moves: ' + moves.map((m) => `${name(m.p)} ${m.d > 0 ? '+' : ''}${m.d}`).join(', '));
      const absent = table.filter((r) => !r.submitted).map((r) => name(r.player));
      if (absent.length) out.push('Did not submit: ' + absent.join(', '));
    }
    console.log(out.join('\n'));
  }
  for (const w of winners) winsSoFar.set(w.submitter, [...(winsSoFar.get(w.submitter) || []), n]);
  for (const l of losers) lastSoFar.set(l.submitter, [...(lastSoFar.get(l.submitter) || []), n]);
  for (const s of subs) { const k = s.artist.toLowerCase(); artistsSeen.set(k, [...(artistsSeen.get(k) || []), { round: n, player: s.submitter }]); }
  if (st) prevLeader = [...st.values()].sort((a, b) => a.position - b.position)[0].player;
}
