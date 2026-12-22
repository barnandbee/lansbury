import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { PALETTE } from '../src/theme/colours.js';
import { THEMES } from '../src/theme/theme.js';
import { groovePath } from '../src/theme/groove.js';

const css = readFileSync(new URL('../src/theme/acid-jazz.css', import.meta.url), 'utf8');
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
// "[data-theme="acid"] :is(#race, #honours) { --above: …; --paper: #07403d; --pop: #d4f534; … }". The second id is on the all-time page, and the third on the preview of a new season.
const sections = [...css.matchAll(/\[data-theme="acid"\] (?::is\()?#(\w+)(?:, #(\w+)(?:, #(\w+))?\))?\s+\{([^}]*)\}/g)].map(([, id, allTime, preview, body]) => ({
  id,
  allTime,
  preview,
  above: body.match(/--above: ([^;]+);/)[1],
  paper: body.match(/--paper: (#\w{6})/)[1],
  pop: body.match(/--pop: (#\w{6})/)[1],
}));

describe('acid jazz theme', () => {
  it('gives every section its own ground', () => {
    expect(sections.map((s) => s.id)).toEqual(['race', 'rounds', 'votes', 'players', 'awards', 'archive', 'lair']);
    expect(new Set(sections.map((s) => s.paper)).size).toBe(7);
  });
  it('melts each section into the one above it, and covers the all-time page', () => {
    expect(sections.map((s) => s.allTime)).toEqual(['honours', 'table', 'duels', 'best', 'lifetime', 'repeats', 'records']);
    expect(sections.map((s) => s.preview).filter(Boolean)).toEqual(['commentary', 'standing', 'runners', 'missing']);
    sections.slice(1).forEach((s, i) => expect(s.above, `above #${s.id}`).toBe(sections[i].paper));
  });
  it('keeps player colours, headings, alerts and text readable on every ground', () => {
    for (const s of sections) {
      for (const slot of PALETTE) expect(contrast(slot.acid, s.paper), `${slot.name} on #${s.id}`).toBeGreaterThanOrEqual(3);
      expect(contrast(s.pop, s.paper), `pop on #${s.id}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast('#fff1cf', s.paper), `ink on #${s.id}`).toBeGreaterThanOrEqual(7);
      expect(contrast('#ffb3a1', s.paper), `alert on #${s.id}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast('#9df5a8', s.paper), `good on #${s.id}`).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('draws closed grooves', () => {
    expect(groovePath(100, 0)).toMatch(/^M.*Z$/);
    expect(groovePath(100, 0)).not.toContain('NaN');
  });
});

describe.each([
  { theme: 'metal', file: 'nu-metal', step: 'dark', ink: '#ece5d6', alert: '#ff9a86', good: '#8fdc8a' },
  { theme: 'synth', file: 'synth-pop', step: 'light', ink: '#1b1038', alert: '#a3121c', good: '#0f6130' },
])('$file theme', ({ theme, file, step, ink, alert, good }) => {
  const text = readFileSync(new URL(`../src/theme/${file}.css`, import.meta.url), 'utf8');
  const grounds = [...text.matchAll(new RegExp(`\\[data-theme="${theme}"\\] :is\\(#(\\w+), #(\\w+)(?:, #(\\w+))?\\)\\s+\\{ --paper: (#\\w{6}); --pop: (#\\w{6}); \\}`, 'g'))];
  it('gives every section on every kind of page its own ground', () => {
    expect(grounds.map((g) => g[1])).toEqual(['race', 'rounds', 'votes', 'players', 'awards', 'archive', 'lair']);
    expect(grounds.map((g) => g[2])).toEqual(['honours', 'table', 'duels', 'best', 'lifetime', 'repeats', 'records']);
    expect(grounds.map((g) => g[3]).filter(Boolean)).toEqual(['commentary', 'standing', 'runners', 'missing']);
    expect(new Set(grounds.map((g) => g[4])).size).toBe(7);
  });
  it('keeps player colours, headings, alerts and text readable on every ground', () => {
    for (const c of [ink, alert, good]) expect(text).toContain(c);
    for (const [, id, , , paper, pop] of grounds) {
      for (const slot of PALETTE) expect(contrast(slot[step], paper), `${slot.name} on #${id}`).toBeGreaterThanOrEqual(3);
      expect(contrast(pop, paper), `pop on #${id}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(ink, paper), `ink on #${id}`).toBeGreaterThanOrEqual(7);
      expect(contrast(alert, paper), `alert on #${id}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(good, paper), `good on #${id}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('the theme menu', () => {
  it('sets every saved theme before first paint', () => {
    const early = readFileSync(new URL('../index.html', import.meta.url), 'utf8').match(/\/\^\(([\w|]+)\)\$\//)[1].split('|');
    expect(early).toEqual(THEMES.map(([key]) => key).filter((k) => k !== 'auto'));
  });
});
