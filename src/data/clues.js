// Searching For Clues: songs and artists with a Cluedo room, weapon or part of a character's name in them.
// Pure functions. The pictures are in clue-sprites.js.
import { cleanTitle } from './trivia.js';

export const CARDS = [
  ['scarlett', 'suspect', 'Miss Scarlett'], ['mustard', 'suspect', 'Colonel Mustard'], ['white', 'suspect', 'Mrs White'],
  ['green', 'suspect', 'Reverend Green'], ['peacock', 'suspect', 'Mrs Peacock'], ['plum', 'suspect', 'Professor Plum'],
  ['candlestick', 'weapon', 'Candlestick'], ['dagger', 'weapon', 'Dagger'], ['piping', 'weapon', 'Lead Piping'],
  ['revolver', 'weapon', 'Revolver'], ['rope', 'weapon', 'Rope'], ['spanner', 'weapon', 'Spanner'],
  ['study', 'room', 'Study'], ['hall', 'room', 'Hall'], ['lounge', 'room', 'Lounge'], ['library', 'room', 'Library'],
  ['billiard', 'room', 'Billiard Room'], ['dining', 'room', 'Dining Room'], ['conservatory', 'room', 'Conservatory'],
  ['ballroom', 'room', 'Ballroom'], ['kitchen', 'room', 'Kitchen'],
  ['black', 'victim', 'Dr Black'],
].map(([key, kind, name]) => ({ key, kind, name }));
const CARD = new Map(CARDS.map((c) => [c.key, c]));
export const KINDS = ['suspect', 'weapon', 'room', 'victim'];

/** What counts, and which card it points to. Two cards means it could be either. */
const WORDS = [
  ['miss|scarlett?s?', 'scarlett'], ['colonels?|mustards?', 'mustard'], ['whites?', 'white'], ['mrs', 'white', 'peacock'],
  ['reverends?|rev|greens?', 'green'], ['peacocks?', 'peacock'], ['professors?|prof|plums?', 'plum'],
  ['doctors?|dr|blacks?', 'black'],
  ['candlesticks?', 'candlestick'], ['daggers?|knife|knives', 'dagger'], ['lead pip(?:e|es|ing)', 'piping'],
  ['revolvers?', 'revolver'], ['ropes?', 'rope'], ['spanners?|wrench(?:es)?', 'spanner'],
  ['study|studies', 'study'], ['halls?', 'hall'], ['lounges?', 'lounge'], ['library|libraries', 'library'],
  ['billiards? rooms?', 'billiard'], ['dining rooms?', 'dining'], ['conservatory|conservatories', 'conservatory'],
  ['ballrooms?', 'ballroom'], ['kitchens?', 'kitchen'],
].map(([words, ...cards]) => ({ cards, re: new RegExp(`(?<![\\p{L}\\p{N}])(?:${words})(?![\\p{L}\\p{N}])`, 'giu') }));

/** Words long enough to be worth spotting inside another one. */
const BURIED = /(?:scarlet|mustard|white|green|peacock|plum|black|candlestick|dagger|knife|revolver|rope|spanner|wrench|study|hall|lounge|library|conservatory|ballroom|kitchen)/iu;

/** A song title without version tags or a "(From "Some Film")". */
const titleOf = (s) => cleanTitle(s.track).replace(/\s*[([]from\s[^)\]]*[)\]]/gi, '').trim();

/** Cut a name into pieces, marking the ones that match: [{ text, hit }]. */
function pieces(text, re) {
  const out = [];
  let at = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > at) out.push({ text: text.slice(at, m.index), hit: false });
    out.push({ text: m[0], hit: true });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ text: text.slice(at), hit: false });
  return out;
}

function mostNamed(counts, kind) {
  const rows = CARDS.filter((c) => c.kind === kind).map((c) => ({ card: c, count: counts.get(c.key) }));
  const top = Math.max(...rows.map((d) => d.count));
  return { count: top, cards: top ? rows.filter((d) => d.count === top).map((d) => d.card) : [] };
}

/** Everything found in a list of submissions. */
export function findClues(submissions) {
  const counts = new Map(CARDS.map((c) => [c.key, 0]));
  const groups = new Map();
  const finders = new Map();
  const songs = new Set();
  const buried = new Map();

  for (const s of submissions) {
    const title = titleOf(s);
    for (const { cards, re } of WORDS) {
      const track = pieces(title, re);
      const artist = pieces(s.artist, re);
      if (![...track, ...artist].some((p) => p.hit)) continue;
      const key = cards.join('+');
      if (!groups.has(key)) groups.set(key, { key, cards: cards.map((k) => CARD.get(k)), exhibits: [] });
      groups.get(key).exhibits.push({ song: s, track, artist });
      for (const k of cards) counts.set(k, counts.get(k) + 1);
      songs.add(s);
    }
    for (const word of `${title} ${s.artist}`.match(/[\p{L}\p{N}]+/gu) || []) {
      const m = word.match(BURIED);
      if (m && !WORDS.some(({ re }) => word.replace(re, '') === '')) buried.set(word.toLowerCase(), { word, clue: m[0].toLowerCase() });
    }
  }
  for (const s of songs) finders.set(s.submitter, (finders.get(s.submitter) || 0) + 1);
  const best = Math.max(0, ...finders.values());

  return {
    total: songs.size,
    counts,
    evidence: [...groups.values()].sort((a, b) => KINDS.indexOf(a.cards[0].kind) - KINDS.indexOf(b.cards[0].kind)
      || b.exhibits.length - a.exhibits.length || a.cards[0].name.localeCompare(b.cards[0].name)),
    accusation: Object.fromEntries(['suspect', 'room', 'weapon'].map((kind) => [kind, mostNamed(counts, kind)])),
    detectives: { count: best, players: [...finders].filter(([, n]) => n === best).map(([p]) => p).sort((a, b) => a.localeCompare(b)) },
    buried: [...buried.values()].sort((a, b) => a.word.localeCompare(b.word)),
  };
}

const either = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} or ${xs[xs.length - 1]}`);

/** "Reverend Green, in the Hall, with the Rope". Ties are left open. */
export function accuse({ suspect, room, weapon }) {
  const names = (d, the = '') => either(d.cards.map((c) => the + c.name));
  return [
    suspect.cards.length ? names(suspect) : 'Person or persons unknown',
    room.cards.length ? `in ${names(room, 'the ')}` : 'in a room nobody has named',
    weapon.cards.length ? `with ${names(weapon, 'the ')}` : 'with a weapon that hasn’t turned up',
  ].join(', ');
}
