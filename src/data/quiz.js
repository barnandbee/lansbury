// Your Year in Quiz Form: ten questions per player, worked out from the season's results. Pure functions.
// The same player always gets the same quiz from the same results.
import { allProfiles, finishCounts, summary } from './stats.js';
import { archetypes, CATALOGUE } from './archetypes.js';
import { titleWords } from './trivia.js';
import { ordinal, plural } from '../util/format.js';

export const QUESTIONS = 10;

/** How each question is answered. The scenes are in src/quiz/. No quiz uses the same one twice. */
export const SCENES = {
  'best-song': 'stage', 'win-count': 'drums', 'podium-count': 'drums',
  'missed-votes': 'zither', 'comments-received': 'zither', 'comments-written': 'zither',
  comment: 'leads', archetype: 'claw',
  'biggest-fan': 'spotlight', favourite: 'desk', toughest: 'judges', nemesis: 'fight',
  'worst-song': 'bin', 'won-round': 'envelopes', 'usual-place': 'piano',
  'league-wins': 'turntable', 'league-missed': 'dog', 'league-word': 'balloons', 'league-song': 'crate',
};
const OPTIONS = 4;

/* ---------------------------------------------------------- seeded shuffling */

function seeded(text) {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(list, random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/* ------------------------------------------------------------------- helpers */

/** The single item with the highest value, or null if it's shared or there's nothing to choose from. */
function clearTop(items, value) {
  const sorted = [...items].sort((a, b) => value(b) - value(a));
  return sorted.length && (sorted.length === 1 || value(sorted[0]) > value(sorted[1])) ? sorted[0] : null;
}

const uniqueBy = (list, key) => [...new Map(list.map((d) => [key(d), d])).values()];
const songLabel = (s) => `${s.track} — ${s.artist}`;
const songOption = (s) => ({ text: songLabel(s), track: s.track, artist: s.artist });
const quote = (s) => `“${s.track}”`;

/** Finishes above and below each other player, over the rounds both had a song in. */
export function rivals(model, player) {
  const own = new Map(model.submissions.filter((s) => s.submitter === player && s.rank).map((s) => [s.round, s.rank]));
  return model.players.filter((p) => p !== player).map((p) => {
    const met = model.submissions.filter((s) => s.submitter === p && s.rank && own.has(s.round));
    return {
      player: p, met: met.length,
      above: met.filter((s) => s.rank < own.get(s.round)).length, // rounds they finished above you
      below: met.filter((s) => s.rank > own.get(s.round)).length,
    };
  }).filter((d) => d.met);
}

/** The opponent with the smallest gap between finishes above and below, over at least half your rounds. */
export function closestRival(model, player) {
  const all = rivals(model, player);
  const most = Math.max(0, ...all.map((d) => d.met));
  return all.filter((d) => d.met >= most / 2)
    .sort((a, b) => Math.abs(a.above - a.below) / a.met - Math.abs(b.above - b.below) / b.met || b.met - a.met)[0] || null;
}

/* ----------------------------------------------------------------- questions */

/**
 * Every question that can be asked of a player. Each is { key, scene, question, options, answer, reveal, quote? },
 * where options are { text, player?, value? } and answer is the index of the right one. A question answered by
 * sliding has `slide` ({ max, value, near, unit }) in place of options: anything within `near` is right.
 * Questions without one clear answer (a tie, too little to go on) are left out.
 */
function writeQuestions(model, player) {
  const profiles = allProfiles(model);
  const me = profiles.find((p) => p.player === player);
  const name = (p) => model.displayName(p);
  const songs = me.songs.filter((s) => s.rank);
  const out = [];

  /** Put the right answer among up to three wrong ones, in an order fixed by the player and question. */
  const ask = (key, question, right, wrong, reveal, { inOrder, quote: said } = {}) => {
    const random = seeded(`${player}|${key}`);
    const others = uniqueBy(wrong, (o) => o.text).filter((o) => o.text !== right.text).slice(0, OPTIONS - 1);
    if (others.length < 2) return;
    const options = inOrder ? [right, ...others].sort(inOrder) : shuffle([right, ...others], random);
    out.push({ key, scene: SCENES[key], question, options, answer: options.indexOf(right), reveal, ...(said ? { quote: said } : {}) });
  };
  const person = (p) => ({ text: name(p), player: p });
  /** Runners-up make the best wrong answers. */
  const people = (cells, key, value = () => undefined) => cells.map((c) => ({ ...person(c[key]), value: value(c) }));
  const song = songOption;
  /** Four numbers on an even scale. The right one is the closest to the answer, which may fall between two. */
  const askClosest = (key, question, value, step, reveal) => {
    const nearest = Math.round(value / step);
    if (Math.abs(value - nearest * step) * 2 >= step) return; // halfway, so there'd be two right answers
    const at = Math.min(Math.floor(seeded(`${player}|${key}`)() * OPTIONS), nearest);
    const options = Array.from({ length: OPTIONS }, (_, i) => (nearest - at + i) * step).map((v) => ({ text: String(v), v }));
    ask(key, question, options[at], options.filter((_, i) => i !== at), reveal, { inOrder: (a, b) => a.v - b.v });
  };
  /** Slide to a number. The scale runs a little past the highest anyone in the league got. */
  const askSlide = (key, question, value, highest, unit, reveal) => {
    if (!value) return;
    const step = highest > 200 ? 50 : 10;
    const max = Math.ceil((highest * 1.05) / step) * step;
    out.push({ key, scene: SCENES[key], question, slide: { max, value, near: Math.max(2, Math.round(max / 10)), unit }, reveal });
  };

  // Your songs
  const best = clearTop(songs, (s) => s.points);
  const byPoints = [...songs].sort((a, b) => b.points - a.points);
  if (best) {
    ask('best-song', 'Which of your songs scored the most points this year?', song(best), byPoints.slice(1, 4).map(song),
      `${quote(best)} took ${plural(best.points, 'point')} in round ${best.round}. ${best.rank === 1 ? 'It won, as you may have mentioned.' : `And it still only came ${ordinal(best.rank)}.`}`);
  }
  const worst = clearTop(songs, (s) => -s.pointsBeforePenalty);
  if (worst) {
    ask('worst-song', 'Which of your songs did the voters like least?', song(worst),
      [...songs].sort((a, b) => a.pointsBeforePenalty - b.pointsBeforePenalty).slice(1, 4).map(song),
      `${quote(worst)} was given ${worst.pointsBeforePenalty ? plural(worst.pointsBeforePenalty, 'point') : 'no points at all'} in round ${worst.round}. Ahead of its time, no doubt.`);
  }
  if (me.wins.length) {
    const random = seeded(`${player}|won-round`);
    const won = shuffle(me.wins, random)[0];
    ask('won-round', 'Which of these rounds did you win?', { text: won.theme }, shuffle(songs.filter((s) => s.rank > 1), random).map((s) => ({ text: s.theme })),
      `Round ${won.round}, with ${quote(won)}. ${me.wins.length === 1 ? 'It was your only win, so well remembered.' : `One of your ${me.wins.length} wins.`}`);
    askClosest('win-count', 'How many rounds did you win?', me.wins.length, 1,
      `You won ${me.wins.length === 1 ? 'round' : 'rounds'} ${me.wins.map((s) => s.round).join(', ')}.`);
  }
  const podiums = songs.filter((s) => s.rank <= 3).length;
  const step = podiums >= 12 ? 5 : podiums >= 6 ? 3 : 2;
  askClosest('podium-count', 'How many times did you finish in the top three?', podiums, step,
    `${podiums} exactly. ${podiums >= 20 ? 'Your spot on the podium has a cushion.' : podiums >= 10 ? 'The podium knows your name.' : 'Quality over quantity.'}`);
  const places = finishCounts(model).rows.find((d) => d.player === player)?.counts.map((count, i) => ({ place: i + 1, count })) || [];
  const usual = clearTop(places, (d) => d.count);
  if (usual) {
    ask('usual-place', 'In which position did you finish most often?', { text: ordinal(usual.place), v: usual.place },
      [...places].sort((a, b) => b.count - a.count).slice(1, 4).map((d) => ({ text: ordinal(d.place), v: d.place })),
      `You came ${ordinal(usual.place)} ${plural(usual.count, 'time')}. ${usual.place === 1 ? 'Show-off.' : usual.place <= 3 ? 'The podium has a dent in it.' : 'Everybody needs a home.'}`, { inOrder: (a, b) => a.v - b.v });
  }
  const highest = (value) => Math.max(...profiles.map(value));
  askSlide('missed-votes', 'How many points did missed votes cost you?', me.penaltyPointsLost, highest((p) => p.penaltyPointsLost), 'points',
    `${plural(me.penaltyPointsLost, 'point')}, from ${plural(me.penalties.length, 'missed vote')}. The dog has been spoken to.`);
  askSlide('comments-received', 'How many comments did your songs get?', me.commentsReceived, highest((p) => p.commentsReceived), 'comments',
    `${plural(me.commentsReceived, 'comment')}. Some of them were even about the song.`);
  askSlide('comments-written', 'How many comments did you write on other people’s songs?', me.commentsGiven, highest((p) => p.commentsGiven), 'comments',
    `${plural(me.commentsGiven, 'comment')}. ${me.commentsGiven >= 200 ? 'The Letters page can’t keep up.' : me.commentsGiven >= 60 ? 'A respectable postbag.' : 'You choose your moments.'}`);

  // You and the others
  const fan = clearTop(me.fans, (c) => c.points);
  if (fan) {
    ask('biggest-fan', 'Who gave your songs the most points?', person(fan.voter), people(me.fans.slice(1), 'voter'),
      `${name(fan.voter)} sent ${plural(fan.points, 'point')} your way, ${fan.points - me.fans[1].points} more than ${name(me.fans[1].voter)}. You owe them a drink.`);
  }
  const regulars = me.fans.filter((c) => c.sharedRounds >= me.fans.reduce((m, d) => Math.max(m, d.sharedRounds), 0) / 2);
  const tough = clearTop(regulars, (c) => -c.perRound);
  if (tough) {
    ask('toughest', 'Who was hardest to impress, giving you the fewest points a round?', { ...person(tough.voter), value: tough.perRound },
      people([...regulars].sort((a, b) => a.perRound - b.perRound).slice(1), 'voter', (c) => c.perRound),
      `${name(tough.voter)} averaged ${tough.perRound.toFixed(2)} points a round for your songs. Nothing personal, presumably.`);
  }
  const favourite = clearTop(me.favourites, (c) => c.points);
  if (favourite) {
    const back = me.fans.find((c) => c.voter === favourite.submitter)?.points ?? 0;
    ask('favourite', 'Whose songs did you give the most points to?', { ...person(favourite.submitter), value: favourite.points }, people(me.favourites.slice(1), 'submitter', (c) => c.points),
      `You gave ${name(favourite.submitter)} ${plural(favourite.points, 'point')} and got ${back} back. ${back >= favourite.points ? 'A sound investment.' : back >= favourite.points * 0.9 ? 'Close enough to even.' : 'Love isn’t always fair.'}`);
  }
  const met = rivals(model, player);
  const nemesis = clearTop(met, (d) => d.above);
  if (nemesis) {
    ask('nemesis', 'Who finished above you in the most rounds?', person(nemesis.player), people([...met].sort((a, b) => b.above - a.above).slice(1), 'player'),
      `${name(nemesis.player)} beat you in ${nemesis.above} of your ${plural(nemesis.met, 'round')} together.`);
  }
  const said = pickComment(model, player);
  if (said) {
    ask('comment', `Who said this about ${quote(said)}?`, person(said.voter),
      shuffle(model.players.filter((p) => p !== player && p !== said.voter && model.didVote(said.round, p)), seeded(`${player}|critics`)).map(person),
      `${name(said.voter)}, in round ${said.round}. It came with ${said.points ? plural(said.points, 'point') : 'no points at all'}.`, { quote: said.comment });
  }
  const type = archetypes(model).get(player);
  if (type) {
    const usable = CATALOGUE.filter((a) => a.key !== type.key && !a.part);
    ask('archetype', 'Last one. Which archetype did the Gazette give you?', { text: type.name, sprite: type.key },
      shuffle(usable, seeded(`${player}|types`)).map((a) => ({ text: a.name, sprite: a.key })), `${type.name}. ${type.tagline}`);
  }

  return out;
}

/**
 * A comment on one of the player's songs: the one picked in quiz.csv, or failing that one that says
 * enough to go on and doesn't name anyone in the league.
 */
function pickComment(model, player) {
  const pick = model.quizPicks.get(player);
  const picked = pick && model.votes.find((v) => v.submitter === player && v.round === pick.round && v.voter === pick.voter && v.comment);
  if (picked) return tidy(picked);
  const names = model.players.flatMap((p) => [p, model.displayName(p), model.displayName(p).split(' ')[0]]).map((n) => n.toLowerCase());
  const usable = model.votes.filter((v) => {
    const text = (v.comment || '').trim();
    return v.submitter === player && v.voter !== player && text.length >= 45 && text.length <= 170 && !names.some((n) => text.toLowerCase().includes(n));
  });
  if (!usable.length) return null;
  // Choose the critic first, or whoever writes the most would be the answer every time.
  const random = seeded(`${player}|comment`);
  const voter = shuffle([...new Set(usable.map((v) => v.voter))].sort(), random)[0];
  const said = shuffle(usable.filter((v) => v.voter === voter), random)[0];
  return tidy(said);
}

const tidy = (v) => ({ ...v, comment: v.comment.trim().replace(/\s+/g, ' ') });

/** Questions on the rest of the league. None has the player themselves as the answer. */
function leagueQuestions(model, player) {
  const out = [];
  const name = (p) => model.displayName(p);
  const scored = model.submissions.filter((s) => s.rank);
  const ask = (key, question, right, wrong, reveal) => {
    if (right.player === player) return;
    const others = uniqueBy(wrong, (o) => o.text).filter((o) => o.text !== right.text).slice(0, OPTIONS - 1);
    if (others.length < 2) return;
    const options = shuffle([right, ...others], seeded(`${player}|${key}`));
    out.push({ key, scene: SCENES[key], question, options, answer: options.indexOf(right), reveal, league: true });
  };
  const askPerson = (key, question, value, reveal) => {
    const rows = model.players.map((p) => ({ player: p, value: value(p) })).sort((a, b) => b.value - a.value);
    const top = clearTop(rows, (d) => d.value);
    if (top && top.value > 0) ask(key, question, { text: name(top.player), player: top.player }, rows.slice(1).map((d) => ({ text: name(d.player), player: d.player })), reveal(top));
  };

  askPerson('league-wins', 'Who won the most rounds this year?', (p) => scored.filter((s) => s.submitter === p && s.rank === 1).length,
    (d) => `${name(d.player)}, with ${d.value}. The mantelpiece is groaning.`);
  askPerson('league-missed', 'Who missed the most votes?', (p) => scored.filter((s) => s.submitter === p && s.didNotVote).length,
    (d) => `${name(d.player)}, with ${plural(d.value, 'missed vote')}. The dog ate them.`);

  const best = clearTop(scored, (s) => s.points);
  if (best && best.submitter !== player) {
    const winners = scored.filter((s) => s.rank === 1).sort((a, b) => b.points - a.points);
    ask('league-song', 'Which song scored the most points all year?', songOption(best), winners.slice(1).map(songOption),
      `${quote(best)}, ${plural(best.points, 'point')} in round ${best.round}. ${name(best.submitter)} entered it.`);
  }
  const words = titleWords(model).top;
  const word = clearTop(words, (d) => d.count);
  if (word) {
    ask('league-word', 'Which word turned up in the most song titles?', { text: word.word }, words.slice(1).map((d) => ({ text: d.word })),
      `“${word.word}”, in ${plural(word.count, 'title')}. Little words like “the” don’t count.`);
  }
  return out;
}

/** Start somewhere different for each player, so that between them the league sees everything. */
const from = (list, start) => list.map((_, i) => list[(start + i) % list.length]);

/** The quiz for one player: seven questions on their year, three on the league's, in a set running order. */
export function buildQuiz(model, player) {
  const mine = new Map(writeQuestions(model, player).map((q) => [q.key, q]));
  const place = [...model.players].sort((a, b) => a.localeCompare(b)).indexOf(player);
  const have = (keys) => keys.filter((k) => mine.has(k));
  const drums = from(have(['win-count', 'podium-count']), place)[0];
  const counts = from(have(['comments-received', 'missed-votes', 'comments-written']), place);
  const zither = counts.find((k) => mine.get(k).slide.value >= mine.get(k).slide.max / 5) || counts[0]; // not all at one end
  const pool = ['biggest-fan', 'nemesis', 'favourite', 'worst-song', 'toughest', 'usual-place', 'won-round'];
  // Some answers give away how many rounds you won.
  const spoils = (k) => drums === 'win-count' && (k === 'won-round' || (k === 'usual-place' && mine.get(k)?.options[mine.get(k).answer].v === 1));
  const extras = from(pool, place * 2).filter((k) => mine.has(k) && !spoils(k));
  const league = from(leagueQuestions(model, player), place);

  const running = [mine.get('best-song'), mine.get(extras[0]), league[0], mine.get(drums), mine.get('comment'),
    league[1], mine.get(zither), mine.get(extras[1]), league[2]].filter(Boolean);
  const spare = extras.slice(2).map((k) => mine.get(k)); // in case something had no clear answer
  const last = mine.get('archetype');
  while (running.length < QUESTIONS - (last ? 1 : 0) && spare.length) running.push(spare.shift());
  return last ? [...running, last] : running;
}

/* ------------------------------------------------------------------- results */

const VERDICTS = [
  [1, 'Full marks. Either you have a remarkable memory or you’ve read this whole website.'],
  [0.8, 'You were clearly there, and taking notes.'],
  [0.5, 'A solid effort. You remember the year roughly as it happened.'],
  [0.3, 'You were present for most of it, in body at least.'],
  [0, 'Are you sure this was your year?'],
];

export const verdict = (right, total) => VERDICTS.find(([least]) => right / total >= least)[1];

/** What gets pasted into the group chat. It gives nothing away. */
export function shareText({ name, season, results, url }) {
  const right = results.filter(Boolean).length;
  return [
    `Your Year in Quiz Form, ${season}`,
    `${name}: ${right}/${results.length}`,
    results.map((r) => (r ? '🟩' : '⬛')).join(''),
    url,
  ].filter(Boolean).join('\n');
}

/** The year in review that follows the score. */
export function yearInReview(model, player) {
  const me = allProfiles(model).find((p) => p.player === player);
  const songs = me.songs.filter((s) => s.rank);
  const best = [...songs].sort((a, b) => b.points - a.points || a.rank - b.rank)[0] || null;
  const table = summary(model).table;
  return {
    name: me.name, position: me.position, players: table.length, total: me.total,
    played: songs.length, wins: me.wins.length, podiums: me.podiums.filter((s) => s.rank).length,
    best, fan: me.fans[0] || null, rival: closestRival(model, player), type: archetypes(model).get(player) || null,
    commentsReceived: me.commentsReceived,
  };
}
