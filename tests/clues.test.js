import { describe, it, expect } from 'vitest';
import { loadRealModel } from './helpers.js';
import { CARDS, findClues, accuse } from '../src/data/clues.js';
import { CLUE_SPRITES, OUTLINE } from '../src/data/clue-sprites.js';
import { PIXELS } from '../src/data/sprites.js';
import { drawMedal } from '../src/data/badges.js';

const song = (track, artist = 'Someone', submitter = 'A') => ({ track, artist, submitter });
const keys = (...songs) => findClues(songs).evidence.map((g) => g.key).sort();

describe('searching for clues', () => {
  it('finds rooms, weapons and parts of names in titles and artists', () => {
    expect(keys(song('At the Library'), song('X', 'The White Stripes'), song('Chelsea Dagger'))).toEqual(['dagger', 'library', 'white']);
    expect(keys(song('Monkey Wrench'), song('X', 'Young Knives'), song('x', 'Reverend And The Makers'))).toEqual(['dagger', 'green', 'spanner']);
    expect(findClues([song('Mrs. Robinson')]).evidence[0].cards.map((c) => c.name)).toEqual(['Mrs White', 'Mrs Peacock']);
  });
  it('needs whole words, and ignores version tags', () => {
    expect(keys(song('Hallelujah'), song('Spybreak!', 'Propellerheads'), song('Pencil Full of Lead'), song('The Cedar Room'))).toEqual([]);
    expect(keys(song('Theme - A Greenway Production from the Kitchen'), song('Theme (From "Dr. No.")'))).toEqual([]);
    expect(findClues([song('Hallelujah')]).buried).toEqual([{ word: 'Hallelujah', clue: 'hall' }]);
    expect(findClues([song('Green Onions')]).buried).toEqual([]);
  });
  it('counts a song once however often it matches', () => {
    const f = findClues([song('Green Green Grass Of Home', 'Green Day')]);
    expect(f.total).toBe(1);
    expect(f.counts.get('green')).toBe(1);
    expect(f.evidence[0].exhibits[0].track.filter((p) => p.hit)).toHaveLength(2);
  });
  it('accuses whoever is named most, and leaves ties open', () => {
    const say = (...songs) => accuse(findClues(songs).accusation);
    expect(say(song('Green Onions'), song('Green Light'), song('White Limo'), song('Study Hall'), song('Rope'))).toBe('Reverend Green, in the Study or the Hall, with the Rope');
    expect(say()).toBe('Person or persons unknown, in a room nobody has named, with a weapon that hasn’t turned up');
  });
  it.each(['', '2025/', '2024/', '2023/', '2022/'])('finds something every season (%s)', (path) => {
    const m = loadRealModel(path);
    const f = findClues(m.submissions);
    expect(f.total).toBeGreaterThan(0);
    for (const g of f.evidence) for (const e of g.exhibits) expect([...e.track, ...e.artist].some((p) => p.hit)).toBe(true);
  });
  it('has a complete picture for every card', () => {
    for (const { key } of CARDS.filter((c) => c.kind !== 'victim')) {
      expect(CLUE_SPRITES[key], key).toHaveLength(16);
      for (const row of CLUE_SPRITES[key]) expect(row, key).toHaveLength(16);
    }
    expect(new Set(OUTLINE.map((r) => r.length)).size).toBe(1);
    for (const c of new Set([...Object.values(CLUE_SPRITES), OUTLINE].flat().join(''))) expect(c === '.' || c in PIXELS, c).toBe(true);
  });
  it('draws a medal for each podium place', () => {
    for (const place of [1, 2, 3]) {
      const rows = drawMedal(place);
      expect(rows).toHaveLength(16);
      for (const row of rows) { expect(row).toHaveLength(16); expect(row).not.toContain(undefined); }
    }
  });
});
