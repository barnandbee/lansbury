// Relatively useless statistics, for The Statistician's Lair. Pure functions over the model.
import { voteMatrix } from './stats.js';

/** Common English filler words, left out of the title word count. */
export const FILLER = new Set(`
a an the and or but nor so yet if then than as of to in on at by for from with without into onto upon over under
about after before up down out off is am are was were be been being do does did done have has had having
i me my mine myself you your yours yourself we us our ours he him his she her hers it its they them their theirs
this that these those there here what which who whom whose when where why how all any both each more most some such
no not only own same too very can will just should now don't i'm it's you're i'll i've i'd we're they're can't won't
ain't that's there's let's isn't didn't doesn't wasn't aren't o oh
`.trim().split(/\s+/));

export const ALPHABET = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', '#'];

/** Drop Spotify version tags (" - Remastered 2011", " - Radio Edit") and featured-artist credits. */
export function cleanTitle(title) {
  return String(title)
    .split(/\s+-\s+/)[0]
    .replace(/[([](?:feat|ft|featuring|with)\.?\s[^)\]]*[)\]]/gi, '')
    .trim();
}

const normalise = (s) => s.normalize('NFD').replace(/\p{M}/gu, '');

/** First letter (A–Z, accents removed), '#' for a digit, null if there's neither. */
export function firstChar(text) {
  for (const ch of normalise(String(text))) {
    if (/\p{L}/u.test(ch)) {
      const up = ch.toUpperCase();
      return /[A-Z]/.test(up) ? up : null;
    }
    if (/\p{N}/u.test(ch)) return '#';
  }
  return null;
}

const words = (title) => (normalise(cleanTitle(title)).toLowerCase().replace(/[’‘]/g, "'")
  .match(/[\p{L}\p{N}]+(?:'[\p{L}]+)*/gu) || []);

/** Most common words in song titles, each counted once per title, filler words left out. */
export function titleWords(model, limit = 10) {
  const counts = new Map();
  const filler = new Map();
  for (const s of model.submissions) {
    for (const w of new Set(words(s.track))) {
      const target = FILLER.has(w) ? filler : counts;
      target.set(w, (target.get(w) || 0) + 1);
    }
  }
  const sort = (m) => [...m.entries()].map(([word, count]) => ({ word, count }))
    .sort((a, b) => b.count - a.count || a.word.localeCompare(b.word));
  const ranked = sort(counts);
  const top = ranked.slice(0, limit);
  const cutoff = top[top.length - 1]?.count;
  const alsoTied = cutoff ? ranked.slice(limit).filter((d) => d.count === cutoff) : [];
  return { top, alsoTied, filler: sort(filler).slice(0, 3), titles: model.submissions.length };
}

function letterStats(names) {
  const counts = new Map(ALPHABET.map((l) => [l, 0]));
  let counted = 0;
  for (const n of names) {
    const c = firstChar(n);
    if (!c) continue;
    counts.set(c, counts.get(c) + 1);
    counted += 1;
  }
  const letters = ALPHABET.filter((l) => l !== '#');
  const used = letters.filter((l) => counts.get(l) > 0);
  const max = Math.max(0, ...used.map((l) => counts.get(l)));
  const min = used.length ? Math.min(...used.map((l) => counts.get(l))) : 0;
  return {
    counts,
    counted,
    most: used.filter((l) => counts.get(l) === max).map((letter) => ({ letter, count: max })),
    least: used.filter((l) => counts.get(l) === min).map((letter) => ({ letter, count: min })),
    never: letters.filter((l) => counts.get(l) === 0),
  };
}

/**
 * First letters of song titles (every submission) and of artists (each artist once,
 * with a leading "The" skipped, so The Beatles count under B).
 */
export function initials(model) {
  const songs = letterStats(model.submissions.map((s) => cleanTitle(s.track)));

  const artistNames = [...new Map(model.submissions.map((s) => [s.artist.toLowerCase(), s.artist])).values()];
  const withThe = artistNames.filter((a) => /^the\s+/i.test(a));
  const artists = letterStats(artistNames.map((a) => a.replace(/^the\s+/i, '')));

  // What T would look like if "The" counted.
  const tWithThe = artists.counts.get('T') + withThe.length;
  const asIs = letterStats(artistNames);
  const rankWithThe = 1 + ALPHABET.filter((l) => l !== 'T' && l !== '#' && asIs.counts.get(l) > tWithThe).length;

  return {
    songs,
    artists: {
      ...artists,
      totalArtists: artistNames.length,
      theCount: withThe.length,
      tWithThe,
      tRankWithThe: rankWithThe,
    },
  };
}

/**
 * Zeros handed out: in each round a player voted in, the other players' songs they gave no points to.
 * Rounds where they didn't vote are left out, so missed deadlines don't count as zeros.
 */
export function zerosGiven(model) {
  const pointed = new Map(); // `${round}|${voter}` -> Set(submission id)
  for (const v of model.votes) {
    if (v.points <= 0) continue;
    const k = `${v.round}|${v.voter}`;
    if (!pointed.has(k)) pointed.set(k, new Set());
    pointed.get(k).add(v.id);
  }
  const byPlayer = new Map();
  for (const [k, ids] of pointed) {
    const [round, voter] = [Number(k.slice(0, k.indexOf('|'))), k.slice(k.indexOf('|') + 1)];
    const eligible = (model.subsByRound.get(round) || []).filter((s) => s.submitter !== voter).length;
    const d = byPlayer.get(voter) || { player: voter, zeros: 0, eligible: 0, rounds: 0 };
    d.zeros += Math.max(0, eligible - ids.size);
    d.eligible += eligible;
    d.rounds += 1;
    byPlayer.set(voter, d);
  }
  return [...byPlayer.values()]
    .map((d) => ({ ...d, share: d.eligible ? d.zeros / d.eligible : 0 }))
    .sort((a, b) => b.zeros - a.zeros || b.share - a.share || a.player.localeCompare(b.player));
}

/**
 * Waiting for a Number Two: each player's longest run of rounds between one round win and the next.
 * Players with a single win are still waiting; players with none are left out.
 */
export function winGaps(model) {
  const winsBy = new Map();
  for (const s of model.submissions) {
    if (s.rank !== 1 || !model.standingsByRound.has(s.round)) continue;
    winsBy.set(s.submitter, [...(winsBy.get(s.submitter) || []), s.round]);
  }
  const gaps = [];
  const waiting = [];
  for (const [player, rounds] of winsBy) {
    rounds.sort((a, b) => a - b);
    if (rounds.length === 1) {
      waiting.push({ player, since: rounds[0], rounds: model.lastScoredRound - rounds[0] });
      continue;
    }
    let best = { gap: -1 };
    for (let i = 1; i < rounds.length; i++) {
      const gap = rounds[i] - rounds[i - 1];
      if (gap > best.gap) best = { gap, from: rounds[i - 1], to: rounds[i] };
    }
    gaps.push({ player, wins: rounds.length, ...best });
  }
  gaps.sort((a, b) => b.gap - a.gap || a.player.localeCompare(b.player));
  waiting.sort((a, b) => b.rounds - a.rounds);
  return { gaps, waiting };
}

/**
 * What if nobody had missed a vote? Each player's total with their no-vote penalties given back.
 * Places use standard competition ranking (1, 2, 2, 4).
 */
export function withoutPenalties(model) {
  const last = model.standingsByRound.get(model.lastScoredRound);
  if (!last) return [];
  const lost = new Map();
  for (const s of model.submissions) {
    if (!s.didNotVote || !model.standingsByRound.has(s.round)) continue;
    lost.set(s.submitter, (lost.get(s.submitter) || 0) + (s.pointsBeforePenalty - s.points));
  }
  const rows = [...last.values()].map((r) => ({
    player: r.player,
    actual: r.total,
    actualPlace: r.position,
    lost: lost.get(r.player) || 0,
    total: r.total + (lost.get(r.player) || 0),
  }));
  rows.sort((a, b) => b.total - a.total || a.actualPlace - b.actualPlace);
  for (const r of rows) r.place = 1 + rows.filter((o) => o.total > r.total).length;
  const full = fullAttendance(model);
  for (const r of rows) {
    r.full = full.get(r.player) ?? r.total;
  }
  for (const r of rows) r.fullPlace = 1 + rows.filter((o) => Math.round(o.full) > Math.round(r.full)).length;
  return rows;
}

/**
 * Estimated final totals for a season in which every player entered and voted in every scored round.
 *
 * Each voter's taste is their average points per shared round to each other player (Section C's
 * "per shared round" figure). Round by round:
 * - a player who missed the vote, or the whole round, hands out that round's usual budget
 *   (20 points in 2026) across everyone else in proportion to their taste;
 * - every real voter keeps their actual ballot, but gives a share of it to the songs that were
 *   missing, again in proportion to their taste, and the rest of their ballot shrinks to match;
 * - nobody loses points for not voting.
 * Every ballot still adds up to the round's budget, so the league's total points are what a full
 * round would have produced.
 * @returns {Map<string, number>} player → estimated total (unrounded)
 */
export function fullAttendance(model) {
  const players = model.players;
  const m = voteMatrix(model);
  // Taste weights, with a fallback to the voter's average for pairs who never shared a round.
  const taste = new Map();
  for (const v of players) {
    const known = players.filter((q) => q !== v && m.get(v, q).sharedRounds > 0).map((q) => m.get(v, q).perRound);
    const fallback = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 1;
    const w = new Map(players.filter((q) => q !== v).map((q) => {
      const c = m.get(v, q);
      return [q, c.sharedRounds ? c.perRound : fallback];
    }));
    let sum = [...w.values()].reduce((a, b) => a + b, 0);
    if (!(sum > 0)) { for (const q of w.keys()) w.set(q, 1); sum = w.size; }
    taste.set(v, { w, sum });
  }
  const share = (v, q) => { const t = taste.get(v); return t.w.get(q) / t.sum; };

  const total = new Map(players.map((p) => [p, 0]));
  const add = (p, x) => total.set(p, total.get(p) + x);
  for (const r of model.scoredRounds) {
    const voters = model.voted.get(r) || new Set();
    const ballots = new Map();
    for (const v of model.votesByRound.get(r) || []) {
      if (!ballots.has(v.voter)) ballots.set(v.voter, new Map());
      const b = ballots.get(v.voter);
      b.set(v.submitter, (b.get(v.submitter) || 0) + v.points);
    }
    const spent = [...ballots.values()].map((b) => [...b.values()].reduce((a, x) => a + x, 0));
    const budget = spent.length ? spent.reduce((a, b) => a + b, 0) / spent.length : model.ballotPoints;
    const missingSongs = players.filter((p) => !model.didSubmit(r, p));
    for (const p of players) {
      if (voters.has(p)) {
        const b = ballots.get(p) || new Map();
        const toMissing = missingSongs.filter((x) => x !== p).reduce((a, x) => a + share(p, x), 0);
        const owned = [...b.values()].reduce((a, x) => a + x, 0);
        const keep = owned * (1 - toMissing);
        for (const [q, pts] of b) add(q, owned ? (pts / owned) * keep : 0);
        for (const x of missingSongs) if (x !== p) add(x, budget * share(p, x));
      } else {
        for (const q of players) if (q !== p) add(q, budget * share(p, q));
      }
    }
  }
  return total;
}

/**
 * A Divided Populus: songs with the most points per vote. Votes are ballots that gave the song
 * points, and points are what voters gave it, before any no-vote penalty. Ties on the last place all stay in.
 */
export function pointsPerVote(model, limit = 5) {
  const rows = [];
  for (const s of model.submissions) {
    const ballots = (model.votesBySub.get(s.id) || []).map((v) => v.points).filter((p) => p > 0);
    if (!ballots.length) continue;
    const points = ballots.reduce((a, b) => a + b, 0);
    rows.push({ song: s, points, votes: ballots.length, ballots: ballots.sort((a, b) => b - a), average: points / ballots.length });
  }
  rows.sort((a, b) => b.average - a.average || b.points - a.points || a.song.round - b.song.round);
  for (const r of rows) r.place = 1 + rows.filter((o) => o.average > r.average).length;
  return rows.filter((r) => r.place <= limit).map((r, _, top) => ({ ...r, tied: top.some((o) => o !== r && o.place === r.place) }));
}

export const INVENTED = 'Invented, meaningless phonetic syllables';
export const NO_WORDS = 'No words at all';
const SYMBOLS = 'Wingdings';
const ENGLISH = 'English';
/** Listed last, and not counted as languages. */
const NOT_LANGUAGES = [NO_WORDS, INVENTED];

/**
 * The languages the songs are sung in. languages.csv tags the songs that aren't wholly in English.
 * A song tagged more than once counts under each language, English included if it's one of them.
 * Titles with no letters or digits are Wingdings; everything else, numbers included, is English.
 */
export function titleLanguages(model) {
  const key = (track, artist) => `${track}|${artist}`.toLowerCase();
  const tags = new Map();
  for (const l of model.languages) {
    if (l.track) tags.set(key(l.track, l.artist), [...(tags.get(key(l.track, l.artist)) || []), l.language]);
  }
  const found = new Map();
  const add = (language, title) => found.set(language, [...(found.get(language) || []), title]);
  const doubles = [];
  let english = 0;
  for (const s of model.submissions) {
    const title = cleanTitle(s.track);
    const tagged = tags.get(key(s.track, s.artist));
    if (tagged) {
      for (const language of tagged) {
        if (language === ENGLISH) english += 1;
        else add(language, title);
      }
      if (tagged.length > 1) doubles.push(title);
    }
    else if (/[\p{L}\p{Nd}]/u.test(title)) english += 1;
    else add(SYMBOLS, title);
  }
  // A row with no track stands for one title, until a real one turns up in that language.
  for (const l of model.languages) if (!l.track && !found.has(l.language)) found.set(l.language, [null]);
  const others = [...found].map(([language, titles]) => ({ language, count: titles.length, titles: titles.filter(Boolean) }))
    .sort((a, b) => NOT_LANGUAGES.indexOf(a.language) - NOT_LANGUAGES.indexOf(b.language)
      || b.count - a.count || a.language.localeCompare(b.language));
  return { english, others, doubles, languages: (english ? 1 : 0) + others.filter((d) => !NOT_LANGUAGES.includes(d.language)).length };
}
