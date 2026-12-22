// Scrabbling For Statistics: song titles and artists scored with English Scrabble letter values. Pure functions.
import { cleanTitle } from './trivia.js';

export const BOARD = 15; // squares across a real board

export const VALUES = Object.fromEntries([
  [1, 'AEILNORSTU'], [2, 'DG'], [3, 'BCMP'], [4, 'FHVWY'], [5, 'K'], [8, 'JX'], [10, 'QZ'],
].flatMap(([points, letters]) => [...letters].map((l) => [l, points])));

const SPECIAL = { Ø: 'O', Æ: 'AE', Œ: 'OE', ß: 'SS', ẞ: 'SS', Ð: 'D', Þ: 'TH', Ł: 'L', Đ: 'D', İ: 'I' };

/** Words of tiles. Accents come off, digits are blanks worth nothing, everything else is skipped. */
export function tiles(text) {
  return String(text).normalize('NFC').split(/[\s\-–—/]+/).map((word) => {
    const plain = [...word].map((c) => SPECIAL[c.toUpperCase()] || c).join('')
      .normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
    return [...plain].filter((c) => c in VALUES || /[0-9]/.test(c)).map((c) => ({ letter: c, points: VALUES[c] ?? 0 }));
  }).filter((w) => w.length);
}

const sum = (word) => word.reduce((a, t) => a + t.points, 0);

export function scoreText(text) {
  const words = tiles(text);
  const wordScores = words.map(sum);
  return { words, wordScores, score: wordScores.reduce((a, b) => a + b, 0), length: words.flat().length };
}

/** Lay words out in rows of squares: null for an empty square, one between words, breaking words only if they must. */
export function layOut(words, across = BOARD) {
  const rows = [[]];
  for (const word of words) {
    let row = rows[rows.length - 1];
    if (row.length && row.length + 1 + word.length > across) { row = []; rows.push(row); }
    if (row.length) row.push(null);
    for (const t of word) {
      if (row.length === across) { row = []; rows.push(row); }
      row.push(t);
    }
  }
  return rows;
}

function rank(names, { limit, maxTiles }) {
  const rows = names.map((d) => ({ ...d, ...scoreText(d.text) }))
    .filter((d) => d.length && d.length <= maxTiles)
    .sort((a, b) => b.score - a.score || a.length - b.length || a.text.localeCompare(b.text));
  for (const r of rows) r.place = 1 + rows.filter((o) => o.score > r.score).length;
  return rows.filter((r) => r.place <= limit);
}

/**
 * Top scorers among song titles (without version tags) and artists that fit on a board: no more tiles
 * than it has squares across, not counting spaces. Each different name once; ties for last place stay in.
 */
export function scrabbleTops(model, { limit = 5, maxTiles = BOARD } = {}) {
  const once = (textOf) => {
    const seen = new Map();
    for (const s of model.submissions) {
      const text = textOf(s);
      const k = text.toLowerCase();
      if (!seen.has(k)) seen.set(k, { text, songs: [] });
      seen.get(k).songs.push(s);
    }
    return [...seen.values()];
  };
  return {
    titles: rank(once((s) => cleanTitle(s.track)), { limit, maxTiles }),
    artists: rank(once((s) => s.artist), { limit, maxTiles }),
  };
}
