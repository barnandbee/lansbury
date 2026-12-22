// Scrabbling For Statistics: the full-width Scrabble card in the Lair.
import { el, clear } from '../util/dom.js';
import { num, plural } from '../util/format.js';
import { BOARD, scrabbleTops, layOut } from '../data/scrabble.js';

const MIN_ROWS = 11;

export function renderScrabble(model) {
  const { titles, artists } = scrabbleTops(model);
  let picked = titles[0] || artists[0];
  if (!picked) return null;

  const board = el('div', { class: 'scrabble__board', role: 'img' });
  const word = el('p', { class: 'scrabble__word' });
  const sums = el('p', { class: 'scrabble__sums' });
  const total = el('span', { class: 'scrabble__total' });
  const play = el('div', { class: 'scrabble__play' }, board,
    el('div', { class: 'scrabble__result', 'aria-live': 'polite' }, el('div', null, word, sums), total));
  const picks = el('div', { class: 'scrabble__picks' });

  function drawBoard() {
    const laid = layOut(picked.words);
    const height = Math.max(MIN_ROWS, laid.length + 2);
    const top = Math.floor((height - laid.length) / 2);
    // Centre the block of words, keeping their left edges in line.
    const left = Math.floor((BOARD - Math.max(...laid.map((r) => r.length))) / 2);
    let n = 0;
    const squares = [];
    for (let r = 0; r < height; r++) {
      for (let c = 0; c < BOARD; c++) {
        const t = laid[r - top]?.[c - left];
        const shade = (r + c) % 7 === 0 || (r - c + 21) % 7 === 0 ? ' is-shaded' : '';
        squares.push(el('span', { class: `scrabble__square${shade}` }, t
          ? el('span', { class: 'scrabble__tile', style: `--n:${n++}` }, t.letter, el('sub', null, t.points || ''))
          : null));
      }
    }
    clear(board);
    board.append(...squares);
    board.setAttribute('aria-label', `Tiles: ${picked.words.flat().map((t) => `${t.letter} ${t.points}`).join(', ')}`);
    word.textContent = picked.text;
    sums.textContent = picked.words.length > 1
      ? picked.wordScores.join(' + ')
      : picked.words[0].map((t) => t.points).join(' + ');
    clear(total);
    total.append(String(picked.score), el('small', null, picked.score === 1 ? ' point' : ' points'));
  }

  function draw() {
    const buttons = [];
    const list = (heading, rows, detail) => el('div', { class: 'scrabble__list' },
      el('h4', null, heading),
      el('ol', null, rows.map((d) => {
        const tied = rows.some((o) => o !== d && o.place === d.place);
        const b = el('button', { type: 'button', 'aria-pressed': String(d === picked), onclick: () => {
          picked = d;
          buttons.forEach((x) => x.b.setAttribute('aria-pressed', String(x.d === picked)));
          drawBoard();
          play.scrollIntoView({ block: 'nearest' });
        } },
        el('span', { class: 'word-list__rank' }, `${d.place}${tied ? '=' : ''}`),
        el('span', { class: 'scrabble__name' }, d.text, el('span', { class: 'scrabble__detail' }, detail(d))),
        el('span', { class: 'tally__figure' }, num(d.score), el('span', { class: 'visually-hidden' }, ' points')));
        buttons.push({ b, d });
        return el('li', null, b);
      })));
    picks.append(
      list('Song titles', titles, (d) => [...new Set(d.songs.map((s) => s.artist))].join(', ')),
      list('Band names', artists, (d) => (d.songs.length === 1 ? d.songs[0].track : plural(d.songs.length, 'song'))));
    drawBoard();
  }
  draw();

  return el('div', { class: 'lair-card scrabble' },
    el('h3', null, 'Scrabbling For Statistics'),
    el('p', { class: 'lair-sub' }, 'The highest-scoring song titles and band names you could fit on a Scrabble board. Pick one to see it in tiles.'),
    el('div', { class: 'scrabble__layout' }, play, picks),
    el('p', { class: 'lair-foot' },
      `Only names of ${BOARD} letters or fewer, not counting spaces, because a board is ${BOARD} squares across. Standard English letter values, with no bonus squares and a bottomless bag (the real one has a single Z). Accents and version tags are ignored, and numbers are played as blanks, worth nothing.`));
}
