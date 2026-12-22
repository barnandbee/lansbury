// Your Year in Quiz Form: ten questions per player, worked out from the season's results. Pure functions.
// The same player always gets the same quiz from the same results.
import { allProfiles, finishCounts, summary } from './stats.js';
import { archetypes, CATALOGUE } from './archetypes.js';
import { titleWords } from './trivia.js';
import { lastPlaces } from './awards.js';
import { one, ordinal, plural } from '../util/format.js';

export const QUESTIONS = 10;
const ABOUT_YOU = 7;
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
 * Every question that can be asked of a player. Each is { key, question, options, answer, reveal, quote? },
 * where options are { text, player? } and answer is the index of the right one. Questions without one
 * clear answer (a tie, too little to go on) are left out.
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
    out.push({ key, question, options, answer: options.indexOf(right), reveal, ...(said ? { quote: said } : {}) });
  };
  const person = (p) => ({ text: name(p), player: p });
  /** Runners-up make the best wrong answers. */
  const people = (cells, key) => cells.map((c) => person(c[key]));
  const song = (s) => ({ text: songLabel(s) });
  /** Four numbers in a row around the right one, which can be any of the four. */
  const askNumber = (key, question, value, step, unit, reveal) => {
    const at = Math.min(Math.floor(seeded(`${player}|${key}`)() * OPTIONS), Math.floor(value / step));
    const values = Array.from({ length: OPTIONS }, (_, i) => value + (i - at) * step);
    const options = values.map((v) => ({ text: unit(v), v }));
    ask(key, question, options[at], options.filter((_, i) => i !== at), reveal, { inOrder: (a, b) => a.v - b.v });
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
    askNumber('win-count', 'How many rounds did you win?', me.wins.length, 1, (v) => String(v),
      `You won ${me.wins.length === 1 ? 'round' : 'rounds'} ${me.wins.map((s) => s.round).join(', ')}.`);
  }
  const artist = clearTop(me.artists, (a) => a.count);
  if (artist && artist.count > 1) {
    ask('artist', 'Which artist did you enter most often?', { text: artist.artist }, me.artists.slice(1).map((a) => ({ text: a.artist })),
      `${artist.artist}, ${plural(artist.count, 'time')}. The royalties are in the post.`);
  }
  const places = finishCounts(model).rows.find((d) => d.player === player)?.counts.map((count, i) => ({ place: i + 1, count })) || [];
  const usual = clearTop(places, (d) => d.count);
  if (usual) {
    ask('usual-place', 'In which position did you finish most often?', { text: ordinal(usual.place), v: usual.place },
      [...places].sort((a, b) => b.count - a.count).slice(1, 4).map((d) => ({ text: ordinal(d.place), v: d.place })),
      `You came ${ordinal(usual.place)} ${plural(usual.count, 'time')}. ${usual.place === 1 ? 'Show-off.' : usual.place <= 3 ? 'The podium has a dent in it.' : 'Everybody needs a home.'}`, { inOrder: (a, b) => a.v - b.v });
  }
  if (me.penaltyPointsLost > 0) {
    const step = Math.max(2, Math.round(me.penaltyPointsLost / 5));
    askNumber('missed-votes', 'How many points did missed votes cost you?', me.penaltyPointsLost, step, (v) => String(v),
      `${plural(me.penaltyPointsLost, 'point')} gone, from ${plural(me.penalties.length, 'missed vote')}. The dog has been spoken to.`);
  }

  // You and the others
  const fan = clearTop(me.fans, (c) => c.points);
  if (fan) {
    ask('biggest-fan', 'Who gave your songs the most points?', person(fan.voter), people(me.fans.slice(1), 'voter'),
      `${name(fan.voter)} sent ${plural(fan.points, 'point')} your way, ${fan.points - me.fans[1].points} more than ${name(me.fans[1].voter)}. You owe them a drink.`);
  }
  const regulars = me.fans.filter((c) => c.sharedRounds >= me.fans.reduce((m, d) => Math.max(m, d.sharedRounds), 0) / 2);
  const tough = clearTop(regulars, (c) => -c.perRound);
  if (tough) {
    ask('toughest', 'Who was hardest to impress, giving you the fewest points a round?', person(tough.voter),
      people([...regulars].sort((a, b) => a.perRound - b.perRound).slice(1), 'voter'),
      `${name(tough.voter)} averaged ${one(tough.perRound)} points a round for your songs. Nothing personal, presumably.`);
  }
  const favourite = clearTop(me.favourites, (c) => c.points);
  if (favourite) {
    const back = me.fans.find((c) => c.voter === favourite.submitter)?.points ?? 0;
    ask('favourite', 'Whose songs did you give the most points to?', person(favourite.submitter), people(me.favourites.slice(1), 'submitter'),
      `You gave ${name(favourite.submitter)} ${plural(favourite.points, 'point')} and got ${back} back. ${back >= favourite.points ? 'A sound investment.' : back >= favourite.points * 0.9 ? 'Close enough to even.' : 'Love isn’t always fair.'}`);
  }
  const met = rivals(model, player);
  const nemesis = clearTop(met, (d) => d.above);
  if (nemesis) {
    ask('nemesis', 'Who finished above you in the most rounds?', person(nemesis.player), people([...met].sort((a, b) => b.above - a.above).slice(1), 'player'),
      `${name(nemesis.player)} beat you in ${nemesis.above} of your ${plural(nemesis.met, 'round')} together.`);
  }
  const given = model.votes.filter((v) => v.voter === player && v.points > 0);
  const top = clearTop(given, (v) => v.points);
  if (top) {
    ask('top-vote', 'Which song got your biggest score of the year?', song(top), [...given].sort((a, b) => b.points - a.points).slice(1, 4).map(song),
      `You gave ${quote(top)} ${plural(top.points, 'point')} in round ${top.round}. ${name(top.submitter)} entered it and is still telling people.`);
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
    ask('archetype', 'Last one. Which archetype did the Gazette give you?', { text: type.name },
      shuffle(usable, seeded(`${player}|types`)).map((a) => ({ text: a.name })), `${type.name}. ${type.tagline}`);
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
    out.push({ key, question, options, answer: options.indexOf(right), reveal, league: true });
  };
  const askPerson = (key, question, value, reveal) => {
    const rows = model.players.map((p) => ({ player: p, value: value(p) })).sort((a, b) => b.value - a.value);
    const top = clearTop(rows, (d) => d.value);
    if (top && top.value > 0) ask(key, question, { text: name(top.player), player: top.player }, rows.slice(1).map((d) => ({ text: name(d.player), player: d.player })), reveal(top, rows[1]));
  };

  askPerson('league-wins', 'Who won the most rounds this year?', (p) => scored.filter((s) => s.submitter === p && s.rank === 1).length,
    (d, next) => `${name(d.player)}, with ${d.value}. ${name(next.player)} managed ${next.value}.`);
  askPerson('league-comments', 'Who wrote the most comments on other people’s songs?', (p) => model.votes.filter((v) => v.voter === p && v.comment).length,
    (d) => `${name(d.player)}, with ${plural(d.value, 'comment')}. The Letters page thanks them.`);
  const lasts = lastPlaces(model);
  askPerson('league-lasts', 'Who came last most often?', (p) => lasts.filter((s) => s.submitter === p).length,
    (d) => `${name(d.player)}, ${plural(d.value, 'time')}, joint last places included. Somebody has to hold the table up.`);
  askPerson('league-missed', 'Who missed the most votes?', (p) => scored.filter((s) => s.submitter === p && s.didNotVote).length,
    (d) => `${name(d.player)}, with ${plural(d.value, 'missed vote')}. The dog ate them.`);

  const best = clearTop(scored, (s) => s.points);
  if (best && best.submitter !== player) {
    const winners = scored.filter((s) => s.rank === 1).sort((a, b) => b.points - a.points);
    ask('league-song', 'Which song scored the most points all year?', { text: songLabel(best) }, winners.slice(1).map((s) => ({ text: songLabel(s) })),
      `${quote(best)}, ${plural(best.points, 'point')} in round ${best.round}. ${name(best.submitter)} entered it.`);
  }
  const artists = new Map();
  for (const s of scored) artists.set(s.artist, (artists.get(s.artist) || 0) + 1);
  const rows = [...artists].map(([artist, count]) => ({ artist, count })).sort((a, b) => b.count - a.count || a.artist.localeCompare(b.artist));
  const artist = clearTop(rows, (d) => d.count);
  if (artist) {
    ask('league-artist', 'Which artist did the league enter most often?', { text: artist.artist }, rows.slice(1).map((d) => ({ text: d.artist })),
      `${artist.artist}, with ${plural(artist.count, 'song')}. ${scored.some((s) => s.artist === artist.artist && s.rank === 1) ? 'At least one of them won.' : 'None of them won.'}`);
  }
  const words = titleWords(model).top;
  const word = clearTop(words, (d) => d.count);
  if (word) {
    ask('league-word', 'Which word turned up in the most song titles?', { text: word.word }, words.slice(1).map((d) => ({ text: d.word })),
      `“${word.word}”, in ${plural(word.count, 'title')}. Little words like “the” don’t count.`);
  }
  return out;
}

/** The quiz for one player: seven questions on their year, three on the league's, in a set running order. */
export function buildQuiz(model, player) {
  const mine = new Map(writeQuestions(model, player).map((q) => [q.key, q]));
  const last = mine.get('archetype');
  mine.delete('archetype');
  const always = ['best-song', 'biggest-fan', 'comment', 'favourite'].filter((k) => mine.has(k));
  const rest = shuffle([...mine.keys()].filter((k) => !always.includes(k)), seeded(`${player}|pick`));
  const chosen = [...always, ...rest].slice(0, ABOUT_YOU - (last ? 1 : 0));
  // Regular questions and extras take turns.
  const extras = chosen.filter((k) => !always.includes(k));
  const you = [];
  always.forEach((k, i) => { you.push(mine.get(k)); if (extras[i]) you.push(mine.get(extras[i])); });
  extras.slice(always.length).forEach((k) => you.push(mine.get(k)));
  const league = shuffle(leagueQuestions(model, player), seeded(`${player}|league`)).slice(0, QUESTIONS - ABOUT_YOU);
  const quiz = [...you];
  [2, 5, 8].forEach((at, i) => { if (league[i]) quiz.splice(at, 0, league[i]); });
  if (last) quiz.push(last);
  return quiz;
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
